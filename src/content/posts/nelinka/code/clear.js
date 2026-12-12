let frame=0;
function draw() {
  const encoder=device.createCommandEncoder();
  const pass=encoder.beginRenderPass({colorAttachments:[{view:context.getCurrentTexture().createView(),
    clearValue:{r:(frame%240)/240,g:0.2,b:0.3,a:1},loadOp:'clear',storeOp:'store'}]});
  pass.end(); device.queue.submit([encoder.finish()]);
  canvas.dataset.frame=String(++frame); canvas.dataset.ready='true';
  requestAnimationFrame(draw);
}
requestAnimationFrame(draw);
