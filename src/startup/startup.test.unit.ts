import { Health } from "../health/health.js";
import { StartUp } from "./startup.js";

describe("StartUp", () => {
  let startup: StartUp<{ value: string }>;
  let health: Health;
  let factoryObjects: () => Promise<{ value: string }>;

  beforeEach(() => {
    health = new Health();
    factoryObjects = jest.fn().mockResolvedValue({ value: "created" });
    startup = new StartUp(health, factoryObjects);
  });

  it("returns factory objects and marks the service healthy after startup", async () => {
    const setStatus = jest.spyOn(health, "setStatus");

    const result = await startup.start();

    expect(factoryObjects).toHaveBeenCalledTimes(1);
    expect(result).toEqual({ value: "created" });
    expect(setStatus).toHaveBeenCalledWith("ok");
  });

  it("runs handlers sequentially in registration order and passes factory objects", async () => {
    let finishFirstHandler: () => void = () => {};
    const firstHandlerFinished = new Promise<void>((resolve) => {
      finishFirstHandler = resolve;
    });
    const events: string[] = [];
    const receivedObjects: { value: string }[] = [];

    startup.registerHandler(
      jest.fn(async (params: { value: string }) => {
        events.push("first-started");
        receivedObjects.push(params);
        await firstHandlerFinished;
        events.push("first-finished");
      }),
    );
    startup.registerHandler(
      jest.fn(async (params: { value: string }) => {
        events.push("second-started");
        receivedObjects.push(params);
      }),
    );

    const startPromise = startup.start();
    await Promise.resolve();

    expect(events).toEqual(["first-started"]);

    finishFirstHandler();
    await startPromise;

    expect(events).toEqual([
      "first-started",
      "first-finished",
      "second-started",
    ]);
    expect(receivedObjects).toEqual([
      { value: "created" },
      { value: "created" },
    ]);
    expect(receivedObjects[0]).toBe(receivedObjects[1]);
  });

  it("marks startup unhealthy and skips remaining handlers after a handler error", async () => {
    const failedHandler = jest
      .fn()
      .mockRejectedValue(new Error("startup failed"));
    const laterHandler = jest.fn().mockResolvedValue(undefined);
    const setStatus = jest.spyOn(health, "setStatus");
    startup.registerHandler(failedHandler);
    startup.registerHandler(laterHandler);

    const result = await startup.start();

    expect(failedHandler).toHaveBeenCalledWith({ value: "created" });
    expect(laterHandler).not.toHaveBeenCalled();
    expect(result).toBeUndefined();
    expect(setStatus).toHaveBeenCalledWith("not-ok");
  });
});
