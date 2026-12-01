import type { Logger } from "@christian-wechsel/logger";
import type { Health } from "../health/health.js";

type Handler = (params: { logger: Logger }) => Promise<void>;

export class StartUp<T> {
  private handlers: Handler[];

  constructor(
    private logger: Logger,
    private health: Health,
    private factoryObjects: () => T | Promise<T>,
  ) {
    this.handlers = [];
  }

  registerHandler(handler: Handler) {
    this.handlers.push(handler);
  }

  async start(): Promise<T | undefined> {
    this.logger.info("Starting up...");
    try {
      for (const handler of this.handlers) {
        await handler({ logger: this.logger });
      }
      const objects = await this.factoryObjects();
      this.health.setStatus("ok");
      return objects;
    } catch (error) {
      this.health.setStatus("not-ok");
      this.logger.error(`${error}`);
      return undefined;
    }
  }
}
