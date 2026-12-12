import cpuUrl from './pose.wasm?url';
import parts from './nelinka-parts.png?url';
import paletteUrl from './puppy.bin?url';
import fragment from './puppy.frag?raw';

// Naga translates the game's puppy.wgsl to GLSL in examples/export_rig.rs.
// One offscreen surface serves all three diagrams. Copy its contents before
// returning control to the browser or asking for another pose.
type DrawPose = (frame: number) => HTMLCanvasElement;
let shared: Promise<DrawPose> | undefined;
export function loadRig() {
  return shared ??= createRig();
}

async function createRig(): Promise<DrawPose> {
  const [image, palette] = await Promise.all([
    fetch(parts).then(r => r.blob()).then(blob => createImageBitmap(blob, {
      premultiplyAlpha:'none', colorSpaceConversion:'none'
    })),
    fetch(paletteUrl).then(r => r.arrayBuffer())
  ]);
  try {
    return gpuRig(image, palette);
  } catch {
    return await cpuRig(image);
  } finally {
    image.close();
  }
}

async function cpuRig(image: ImageBitmap): Promise<DrawPose> {
  const {instance} = await WebAssembly.instantiate(await fetch(cpuUrl).then(r => r.arrayBuffer()));
  const wasm = instance.exports as {
    memory: WebAssembly.Memory;
    parts(): number;
    draw(index: number): number;
  };
  const canvas = document.createElement('canvas');
  canvas.width = image.width;
  canvas.height = image.height;
  const ctx = canvas.getContext('2d')!;
  ctx.drawImage(image, 0, 0);
  const input = wasm.parts();
  new Uint8Array(wasm.memory.buffer, input, image.width * image.height * 4)
    .set(ctx.getImageData(0, 0, image.width, image.height).data);
  canvas.height = 228;
  return runFrame => {
    const ptr = wasm.draw(8 + runFrame);
    const rgba = new Uint8ClampedArray(wasm.memory.buffer, ptr, canvas.width * canvas.height * 4);
    ctx.putImageData(new ImageData(rgba, canvas.width, canvas.height), 0, 0);
    return canvas;
  };
}

function gpuRig(image: ImageBitmap, palette: ArrayBuffer): DrawPose {
  const canvas = document.createElement('canvas');
  canvas.width = 456;
  canvas.height = 228;
  const gl = canvas.getContext('webgl2', {premultipliedAlpha:false, antialias:false, depth:false});
  if (!gl) throw new Error('The Blender pose preview requires WebGL 2.');
  const program = gl.createProgram()!;
  const vertex = `#version 300 es
    smooth out vec2 _vs2fs_location0;
    void main() {
      vec2 uv = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
      _vs2fs_location0 = uv;
      gl_Position = vec4(uv * vec2(2., -2.) + vec2(-1., 1.), 0., 1.);
    }`;
  for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]] as const) {
    const shader = gl.createShader(type)!;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader,gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader)!);
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program,gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program)!);
  gl.useProgram(program);
  const frame = new Float32Array(4);
  const indexBuffer = gl.createBuffer();
  for (let i=0; i<gl.getProgramParameter(program,gl.ACTIVE_UNIFORM_BLOCKS); i++) {
    const size = gl.getActiveUniformBlockParameter(program,i,gl.UNIFORM_BLOCK_DATA_SIZE);
    const isIndex = size === frame.byteLength;
    if (!isIndex && size !== palette.byteLength) throw Error('Incompatible pose palette');
    const buffer = isIndex ? indexBuffer : gl.createBuffer();
    gl.uniformBlockBinding(program,i,i);
    gl.bindBufferBase(gl.UNIFORM_BUFFER,i,buffer);
    gl.bufferData(gl.UNIFORM_BUFFER,isIndex ? frame.buffer : palette,isIndex ? gl.DYNAMIC_DRAW : gl.STATIC_DRAW);
  }
  gl.bindTexture(gl.TEXTURE_2D,gl.createTexture());
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,image);

  gl.bindBuffer(gl.UNIFORM_BUFFER,indexBuffer);
  return runFrame => {
    frame[0] = 8 + runFrame; // The eight walking poses precede the run.
    gl.bufferSubData(gl.UNIFORM_BUFFER,0,frame);
    gl.drawArrays(gl.TRIANGLES,0,3);
    return canvas;
  };
}
