var express = require('express');
var i18n = require('i18n');
var path = require('path');
var favicon = require('serve-favicon');
var logger = require('morgan');
var cookieParser = require('cookie-parser');

var routes = require('./routes/index');

var app = express();

// i18n se configura ANTES de usar i18n.init
i18n.configure({
  locales: ['es', 'en'],
  defaultLocale: 'es',
  directory: path.join(__dirname, 'locales'),
  cookie: 'lang',
  queryParameter: 'lang',   // /coinbase?lang=en
  updateFiles: false        // no reescribir los .json en tiempo de ejecución
});

// view engine
app.set('views', path.join(__dirname, 'views'));
app.set('view engine', 'pug');

app.use(favicon(path.join(__dirname, 'public', 'favicon.ico')));
app.use(logger('dev'));
app.use(cookieParser());
app.use(i18n.init);
app.use(express.static(path.join(__dirname, 'public')));

// Librerías de terceros servidas desde node_modules (sin CDN, sin duplicados)
function vendor(mod, sub) {
  return express.static(path.join(__dirname, 'node_modules', mod, sub));
}
app.use('/vendor/forge', vendor('node-forge', 'dist'));
app.use('/vendor/md5', vendor('blueimp-md5', 'js'));
app.use('/vendor/sha512', vendor('js-sha512', 'build'));

app.use('/', routes);

// 404
app.use(function (req, res, next) {
  var err = new Error('Página no encontrada');
  err.status = 404;
  next(err);
});

// manejador de errores (con stacktrace solo en desarrollo)
app.use(function (err, req, res, next) {
  var status = err.status || 500;
  res.status(status);
  res.render('error', {
    message: err.message,
    status: status,
    error: req.app.get('env') === 'development' ? err : {}
  });
});

module.exports = app;