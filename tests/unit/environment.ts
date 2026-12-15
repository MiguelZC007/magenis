import { mkdir, writeFile } from 'node:fs/promises';
import { afterAll } from 'vitest';

afterAll(async () => {
  const counters = Reflect.get(globalThis, '__coverage__');
  if (!counters) return;
  const dir = 'coverage/unit/raw';
  await mkdir(dir, { recursive: true });
  await writeFile(`${dir}/${crypto.randomUUID()}.json`, JSON.stringify(counters));
});

if (typeof window !== 'undefined') {
  Object.defineProperty(window, 'AnimationEvent', {
    configurable: true,
    value: class extends Event {},
  });
  Object.defineProperty(window, 'PointerEvent', {
    configurable: true,
    value: class extends MouseEvent {
      readonly pointerType: string;
      constructor(type: string, options: PointerEventInit = {}) {
        super(type, options);
        this.pointerType = options.pointerType ?? 'mouse';
      }
    },
  });
}
