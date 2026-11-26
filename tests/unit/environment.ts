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
