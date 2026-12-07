const redis = require("redis");

const DEFAULT_PREFIX = "capitalgraph_v2:";

let client = null;
let customClient = null;

function getPrefix() {
  return process.env.REDIS_PREFIX || DEFAULT_PREFIX;
}

function prefixKey(key) {
  const prefix = getPrefix();
  return key.startsWith(prefix) ? key : `${prefix}${key}`;
}

function createRedisClient() {
  const host = process.env.REDIS_HOST;
  const port = Number(process.env.REDIS_PORT);
  const password = process.env.REDIS_PASS;

  if (!host || !port) {
    throw new Error("REDIS_HOST and REDIS_PORT must be configured");
  }

  const instance = redis.createClient({
    socket: { host, port },
    password: password || undefined,
  });

  instance.on("connect", () => console.log("Redis connected"));
  instance.on("error", (err) => console.error("Redis error:", err.message));
  return instance;
}

async function getClient() {
  if (customClient) return customClient;
  if (!client) {
    client = createRedisClient();
  }
  if (!client.isOpen) {
    await client.connect();
  }
  return client;
}

async function connectRedis() {
  return getClient();
}

async function disconnectRedis() {
  if (client && client.isOpen) {
    await client.quit();
  }
  client = null;
}

function setRedisClient(mockClient) {
  customClient = mockClient;
}

module.exports = {
  getPrefix,
  prefixKey,
  connectRedis,
  disconnectRedis,
  setRedisClient,
  async get(key) {
    const c = await getClient();
    return c.get(prefixKey(key));
  },
  async set(key, value, options) {
    const c = await getClient();
    return c.set(prefixKey(key), value, options);
  },
  async del(key) {
    const c = await getClient();
    return c.del(prefixKey(key));
  },
  async incr(key) {
    const c = await getClient();
    return c.incr(prefixKey(key));
  },
  async expire(key, seconds) {
    const c = await getClient();
    return c.expire(prefixKey(key), seconds);
  },
  async exists(key) {
    const c = await getClient();
    return c.exists(prefixKey(key));
  },
  async ttl(key) {
    const c = await getClient();
    return c.ttl(prefixKey(key));
  },
};
