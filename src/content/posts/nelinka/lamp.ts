import wasmUrl from './lamp.wasm?url';
import shader from './light.wgsl?raw';

type Point = [number, number];
type Lamp = WebAssembly.Exports & { memory: WebAssembly.Memory; lamp(x: number): number; landing(ms: number): number };

// Both diagrams share the pinned build of Nelinka/examples/lamp.rs.
let modulePromise: Promise<Lamp> | undefined;
function loadModule() {
  return modulePromise ??= fetch(wasmUrl).then(r => r.arrayBuffer())
    .then(bytes => WebAssembly.instantiate(bytes, {}))
    .then(({instance}) => instance.exports as Lamp);
}

export async function loadMesh() {
  const wasm = await loadModule();
  return (ms: number) => {
    const ptr = wasm.landing(ms);
    const data = new Float32Array(wasm.memory.buffer, ptr);
    const [count, length] = data;
    let offset = 2;
    const vertices = Array.from({length: count}, () => ({
      x:data[offset++], y:data[offset++], u:data[offset++], v:data[offset++]
    }));
    return {vertices, indices:data.slice(offset,offset+length)};
  };
}

export async function loadLamp() {
  const wasm = await loadModule();
  return (position: number) => {
    const ptr = wasm.lamp(position);
    const values = new Float32Array(wasm.memory.buffer, ptr);
    const [radius, x, lampY] = values;
    let offset = 3;
    function points() {
      const count = values[offset++];
      return Array.from({length: count}, (): Point => [values[offset++], values[offset++]]);
    }
    const neli = points(), ledge = points(), vertices = points();
    const triangles: Point[][] = [];
    for (let i=0; i<vertices.length; i+=3) triangles.push(vertices.slice(i,i+3));
    return {radius, x, lampY, neli, ledge, triangles};
  };
}

// Use Nelinka's unmodified fragment shader with a single full-screen triangle.
// The game's instanced vertex buffers aren't needed for the diagram.
export async function gpuResolver(onLost: () => void) {
  const adapter = await navigator.gpu?.requestAdapter();
  if (!adapter) return;
  const device = await adapter.requestDevice();
  const surface = document.createElement('canvas');
  surface.width = surface.height = 256;
  const context = surface.getContext('webgpu');
  if (!context) return;
  const format = navigator.gpu.getPreferredCanvasFormat();
  context.configure({device, format, alphaMode:'premultiplied'});
  const module = device.createShaderModule({code: shader + `
    @vertex fn fullscreen(@builtin(vertex_index) id:u32) -> Out {
      let uv = vec2<f32>(f32((id << 1u) & 2u), f32(id & 2u));
      return Out(vec4<f32>(uv * vec2f(2,-2) + vec2f(-1,1), 0, 1), uv, vec4f(1));
    }`});
  const pipeline = await device.createRenderPipelineAsync({
    layout:'auto', vertex:{module,entryPoint:'fullscreen'},
    fragment:{module,entryPoint:'fs',targets:[{format,blend:{
      color:{srcFactor:'src-alpha',dstFactor:'one-minus-src-alpha'},
      alpha:{srcFactor:'one',dstFactor:'one-minus-src-alpha'}
    }}]}
  });
  const texture = device.createTexture({
    size:[512,512], format:'rgba8unorm',
    usage:GPUTextureUsage.COPY_DST | GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.RENDER_ATTACHMENT
  });
  const group = device.createBindGroup({layout:pipeline.getBindGroupLayout(1),entries:[
    {binding:0,resource:texture.createView()},
    {binding:1,resource:device.createSampler({minFilter:'linear',magFilter:'linear'})}
  ]});
  void device.lost.then(onLost);
  return (mask: HTMLCanvasElement, light: HTMLCanvasElement, tint: HTMLCanvasElement) => {
    device.queue.copyExternalImageToTexture({source:mask},{texture},[512,512]);
    const encoder = device.createCommandEncoder();
    const pass = encoder.beginRenderPass({colorAttachments:[{
      view:context.getCurrentTexture().createView(), loadOp:'clear',storeOp:'store',clearValue:[0,0,0,0]
    }]});
    pass.setPipeline(pipeline);
    pass.setBindGroup(1,group);
    pass.draw(3);
    pass.end();
    device.queue.submit([encoder.finish()]);
    const preview = light.getContext('2d')!;
    preview.fillStyle = 'black';
    preview.fillRect(0,0,256,256);
    preview.drawImage(surface,0,0);
    const warm = tint.getContext('2d')!;
    warm.save();
    warm.drawImage(light,0,0);
    warm.globalCompositeOperation = 'multiply';
    warm.fillStyle = 'rgb(255 158 61)';
    warm.fillRect(0,0,256,256);
    warm.globalCompositeOperation = 'destination-in';
    warm.globalAlpha = .38;
    warm.drawImage(surface,0,0);
    warm.restore();
  };
}

// assets/shaders/light.wgsl. At half resolution each bilinear sample averages
// four mask texels. The shader's four-texel spacing is two pixels here.
export function cpuResolver(mask: HTMLCanvasElement, light: HTMLCanvasElement, tint: HTMLCanvasElement, blur = true) {
  const ctx = light.getContext('2d', {willReadFrequently:true})!;
  ctx.drawImage(mask,0,0,256,256);
  const image = ctx.getImageData(0,0,256,256);
  const input = image.data.slice();
  const color = ctx.createImageData(256,256);
  const clamp = (x:number) => Math.min(255,Math.max(0,x));
  for (let y=0; y<256; y++) {
    for (let x=0; x<256; x++) {
      const p = 4*(256*y+x);
      let shadow = blur ? 0 : 16*input[p];
      for (let j=-1; blur && j<=1; j++) {
        for (let i=-1; i<=1; i++) {
          const weight = (2-Math.abs(i))*(2-Math.abs(j));
          shadow += weight*input[4*(256*clamp(y+2*j)+clamp(x+2*i))];
        }
      }
      const u = (x+.5)/128-1, v = (y+.5)/128-1;
      const strength = (1-shadow/(16*255))*Math.max(0,1-u*u-v*v)**2;
      image.data[p] = image.data[p+1] = image.data[p+2] = 255*strength;
      // The game blends white onto transparent, then tints the resulting texture.
      color.data[p] = 255*strength;
      color.data[p+1] = 255*.62*strength;
      color.data[p+2] = 255*.24*strength;
      color.data[p+3] = 255*.38*strength;
    }
  }
  ctx.putImageData(image,0,0);
  tint.getContext('2d')!.putImageData(color,0,0);
}
