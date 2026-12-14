require('dotenv').config({ quiet: true });
const app = require('./app');
const port = Number(process.env.PORT || 4000);
app.listen(port, () => console.log('API tại http://localhost:' + port));
