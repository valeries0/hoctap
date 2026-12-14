const { once } = require('node:events');
const app = require('../src/app');
const { createFixture, assertTestDatabase } = require('./fixtures');

class Ctx {
  static async start(t) {
    const ctx = new Ctx();
    const server = app.listen(0, '127.0.0.1');
    t.after(() => new Promise(resolve => server.close(resolve)));
    await once(server, 'listening');
    ctx.url = 'http://127.0.0.1:' + server.address().port + '/api';
    return ctx;
  }

  request(path, options) {
    const method = (options?.method || 'GET').toUpperCase();
    if (!['GET', 'HEAD', 'OPTIONS'].includes(method)) assertTestDatabase();
    return fetch(this.url + path, options);
  }

  async fixture(t) {
    const fixture = await createFixture(this);
    t.after(() => fixture.cleanup());
    return fixture;
  }
}

module.exports = { Ctx, createFixture };
