// The C ABI in src/abi.blood. Handles stay as bigint, pointers are wasm32.
interface Exports extends WebAssembly.Exports {
  memory: WebAssembly.Memory;
  __wasm_call_ctors: () => void;
  blood_alloc: (bytes: number, alignment: number) => number;
  blood_free: (ptr: number, bytes: number) => void;
  ij_load: (data: number, length: number, snapshot: number, out: number, size: number) => bigint;
  ij_tick: (game: bigint, axis: number, jump: number, out: number, size: number) => number;
  ij_free: (game: bigint) => number;
  ij_compare: (upperFirst: number, speed: number, out: number, size: number) => void;
}

export const Input = { origin: 2, stride: 7 };
export const Frame = {
  bgX: 0, bgY: 1, angle: 2, boost: 3, vx: 4, vy: 5, picked: 6, complete: 7, fallen: 8,
  objects: 9, stride: 3, // x, y, sprite frame (-1 if hidden)
};

export class IronJump {
  private readonly wasm: Exports;
  private handle = 0n;
  private out = 0;
  private size = 0;

  constructor(instance: WebAssembly.Instance) {
    this.wasm = instance.exports as Exports;
    this.wasm.__wasm_call_ctors();
  }

  private allocate(size: number) {
    const ptr = this.wasm.blood_alloc(size * 4, 16) >>> 0;
    if (!ptr) throw new Error('IronJump could not allocate a buffer');
    return ptr;
  }

  // A Wasm allocation can grow memory and detach a previous view.
  private frame() {
    return new Float32Array(this.wasm.memory.buffer, this.out, this.size);
  }

  load(data: number[], snapshotCrates = false) {
    const count = (data.length - Input.origin) / Input.stride;
    if (!Number.isInteger(count) || count < 0) throw new Error('Invalid level length');
    this.close();
    this.size = Frame.objects + Frame.stride * count;
    this.out = this.allocate(this.size);
    const ptr = this.allocate(data.length);
    new Float32Array(this.wasm.memory.buffer, ptr, data.length).set(data);
    this.handle = this.wasm.ij_load(ptr, data.length, Number(snapshotCrates), this.out, this.size);
    this.wasm.blood_free(ptr, data.length * 4);
    if (this.handle === 0n) {
      this.close();
      throw new Error('IronJump rejected the level');
    }
    return this.frame();
  }

  step(axis: number, jump: boolean) {
    if (!this.wasm.ij_tick(this.handle, axis, Number(jump), this.out, this.size)) {
      throw new Error('IronJump could not advance the level');
    }
    return this.frame();
  }

  compare(ticks: number, upperFirst: boolean, speed: number) {
    const size = (ticks + 1) * 4;
    const ptr = this.allocate(size);
    this.wasm.ij_compare(Number(upperFirst), speed, ptr, size);
    const values = new Float32Array(this.wasm.memory.buffer, ptr, size).slice();
    this.wasm.blood_free(ptr, size * 4);
    return values;
  }

  close() {
    if (this.handle) this.wasm.ij_free(this.handle);
    if (this.out) this.wasm.blood_free(this.out, this.size * 4);
    this.handle = 0n;
    this.out = 0;
  }
}
