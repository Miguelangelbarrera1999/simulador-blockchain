var express = require('express');
var router = express.Router();

// Páginas del simulador. Las demos heredadas (blockchain, distributed, tokens) se eliminaron.
var pages = ['hash', 'block', 'coinbase'];

router.get('/', function (req, res) {
  res.render('index', { page: 'index' });
});

router.get('/:page', function (req, res, next) {
  if (pages.indexOf(req.params.page) === -1) return next(); // cae al 404
  res.render(req.params.page, { page: req.params.page });
});

module.exports = router;