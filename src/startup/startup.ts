import type { Health } from "../health/health.js";

type Handler<T> = (params: T) => Promise<void>;

export class StartUp<T> {
  private handlers: Handler<T>[];

  constructor(
    private health: Health,
    private factoryObjects: () => T | Promise<T>,
  ) {
    this.handlers = [];
  }

  registerHandler(handler: Handler<T>) {
    this.handlers.push(handler);
  }

  async start(): Promise<T | undefined> {
    try {
      const objects = await this.factoryObjects();
      for (const handler of this.handlers) {
        await handler(objects);
      }
      this.health.setStatus("ok");
      return objects;
    } catch (error) {
      this.health.setStatus("not-ok");
      return undefined;
    }
  }
}
