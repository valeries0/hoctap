require('dotenv').config({ quiet: true });
const app = require('./app');
const port = Number(process.env.PORT || 4000);
const { runDue } = require('./services/publications');
async function poll() {
  try {
    await runDue();
  } catch (error) {
    console.error('Không thể đọc lịch công bố', error.code);
  }
  setTimeout(poll, 2000).unref();
}
app.listen(port, () => {
  console.log('API tại http://localhost:' + port);
  void poll();
});
