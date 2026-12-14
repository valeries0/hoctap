const { once } = require('node:events');
const app = require('../src/app');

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
    return fetch(this.url + path, options);
  }
}

module.exports = { Ctx };
