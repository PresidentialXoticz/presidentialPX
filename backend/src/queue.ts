import { Queue } from "bullmq";
import { Redis } from "ioredis";
import type { AppConfig } from "./config.js";
import type { InboundEmail } from "./inbound-email.js";

export const inboundQueueName = "inbound-email";

export const createQueueConnection = (config: AppConfig) =>
  new Redis(config.REDIS_URL, {
    maxRetriesPerRequest: null,
    enableReadyCheck: true,
  });

export const createInboundQueue = (connection: Redis) =>
  new Queue<InboundEmail>(inboundQueueName, {
    connection,
    defaultJobOptions: {
      attempts: 5,
      backoff: { type: "exponential", delay: 2_000 },
      removeOnComplete: { age: 7 * 24 * 60 * 60, count: 10_000 },
      removeOnFail: { age: 30 * 24 * 60 * 60, count: 10_000 },
    },
  });
