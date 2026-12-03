/* =====================================================================
   Simulador Blockchain: lógica principal (página /coinbase)

   Modelo de cada bloque:
     cabecera = nonce + merkleRoot + datosDelBloque
     PoW      = MD5(cabecera)      -> debe empezar por los ceros de 'pattern'
     Hash     = SHA-512(cabecera)  -> es lo que enlaza al bloque siguiente
   datosDelBloque = número + coinbase + (valor+de+para de cada tx) + hash anterior

   Las transacciones se firman UNA sola vez al cargar (RSA) y después solo se
   verifican contra esa firma guardada: si alguien cambia un dato, la firma falla.
   ===================================================================== */

var BLOCKS = 5;          // bloques por cadena
var PEERS = 3;           // número de peers (cadenas)
var TX_PER_BLOCK = 16;   // transacciones exactas para poder minar

var difficultyMajor = 3; // ceros requeridos al inicio del MD5 del PoW
var pattern = new Array(difficultyMajor + 1).join('0');
var maximumNonce = 5000000; // tope de seguridad (con 3 ceros se halla en ~4096 intentos)

var rsaKeys = {};        // usuario -> par de claves RSA
var txPublicKeys = {};   // transacción -> clave pública del firmante original
var pseudonymMap = {};   // nombre real -> seudónimo

/////////////////////////
// utilidades de DOM
/////////////////////////
function bid(block, chain) { return '#block' + block + 'chain' + chain; }
function txField(block, chain, i, field) { return $(bid(block, chain) + 'tx' + i + field); }
function countTxs(block, chain) {
  var n = 0;
  while (txField(block, chain, n, 'value').length > 0) n++;
  return n;
}
function peerName(chain) { return 'ABC'.charAt(chain - 1); }

function readTxs(block, chain) {
  var txs = [], n = countTxs(block, chain);
  for (var i = 0; i < n; i++) {
    txs.push({
      id: block + '-' + i,
      value: txField(block, chain, i, 'value').val(),
      from: txField(block, chain, i, 'from').val(),
      to: txField(block, chain, i, 'to').val(),
      signature: txField(block, chain, i, 'signature').val()
    });
  }
  return txs;
}

// Datos del bloque (sin nonce): número + coinbase + transacciones + hash anterior
function getText(block, chain) {
  var b = bid(block, chain);
  var s = $(b + 'number').val() + $(b + 'coinbasevalue').val() + $(b + 'coinbaseto').val();
  readTxs(block, chain).forEach(function (tx) { s += tx.value + tx.from + tx.to; });
  return s + $(b + 'previous').val();
}

/////////////////////////
// hashes y Merkle
/////////////////////////
function sha256Hex(s) {
  var md = forge.md.sha256.create();
  md.update(s, 'utf8');
  return md.digest().toHex();
}

function calculateMerkleRoot(transactions) {
  if (transactions.length === 0) return '';
  var hashes = transactions.map(function (tx) { return sha256Hex(JSON.stringify(tx)); });
  while (hashes.length > 1) {
    if (hashes.length % 2 !== 0) hashes.push(hashes[hashes.length - 1]); // duplica el último si es impar
    var next = [];
    for (var i = 0; i < hashes.length; i += 2) next.push(sha256Hex(hashes[i] + hashes[i + 1]));
    hashes = next;
  }
  return hashes[0];
}

function calculateAccumulatedHash(block, chain) {
  var combined = '';
  for (var i = 1; i <= block; i++) combined += $(bid(i, chain) + 'hash').val();
  return sha512(combined);
}

/////////////////////////
// seudónimos
/////////////////////////
function getOrGeneratePseudonym(name) {
  if (name.indexOf('user-') === 0) return name; // ya es un seudónimo
  if (!pseudonymMap[name]) {
    var used = Object.keys(pseudonymMap).map(function (k) { return pseudonymMap[k]; });
    var id;
    do { id = 'user-' + Math.random().toString(16).slice(2, 6); } while (used.indexOf(id) !== -1);
    pseudonymMap[name] = id;
  }
  return pseudonymMap[name];
}

function getRealName(pseudo) {
  for (var real in pseudonymMap) {
    if (pseudonymMap[real] === pseudo) return real;
  }
  return null;
}

// Sustituye los nombres de una cadena por seudónimos (solo al cargar)
function pseudonymizeChain(chain) {
  for (var block = 1; block <= BLOCKS; block++) {
    var cb = $(bid(block, chain) + 'coinbaseto');
    cb.val(getOrGeneratePseudonym(cb.val()));
    var n = countTxs(block, chain);
    for (var i = 0; i < n; i++) {
      var from = txField(block, chain, i, 'from'), to = txField(block, chain, i, 'to');
      from.val(getOrGeneratePseudonym(from.val()));
      to.val(getOrGeneratePseudonym(to.val()));
    }
  }
  $('#pseudonymMapDisplay').text(Object.keys(pseudonymMap).map(function (real) {
    return real + ' → ' + pseudonymMap[real];
  }).join('\n'));
}

// El botón del ojo solo MUESTRA el nombre real; no toca los datos del bloque
$(document).on('click', '.reveal-name', function () {
  var span = $(this);
  if (span.data('icon') === undefined) span.data('icon', span.text() || '👁');
  if (span.data('showing')) {
    span.text(span.data('icon')).attr('title', 'Mostrar nombre real').data('showing', false);
  } else {
    span.text(span.attr('data-real')).attr('title', 'Ocultar nombre real').data('showing', true);
  }
});

/////////////////////////
// firmas RSA
/////////////////////////
function getKeyPairFor(user) {
  if (!rsaKeys[user]) rsaKeys[user] = forge.pki.rsa.generateKeyPair({ bits: 1024, e: 0x10001 });
  return rsaKeys[user];
}

function txKey(block, chain, i) { return 'b' + block + 'c' + chain + 't' + i; }

function digestFor(id, value, from, to) {
  var md = forge.md.sha256.create();
  md.update(id + value + from + to, 'utf8');
  return md;
}

// Firma una transacción UNA vez y guarda la clave pública del firmante
function signTransaction(block, chain, i) {
  var id = block + '-' + i;
  var value = txField(block, chain, i, 'value').val();
  var from = txField(block, chain, i, 'from').val();
  var to = txField(block, chain, i, 'to').val();
  var keypair = getKeyPairFor(from);
  var signature = forge.util.encode64(keypair.privateKey.sign(digestFor(id, value, from, to)));
  txField(block, chain, i, 'signature').val(signature);
  txPublicKeys[txKey(block, chain, i)] = keypair.publicKey;
}

function signBlock(block, chain) {
  var n = countTxs(block, chain);
  for (var i = 0; i < n; i++) signTransaction(block, chain, i);
}

// Verifica los datos ACTUALES contra la firma guardada
function verifyTransaction(block, chain, i) {
  var publicKey = txPublicKeys[txKey(block, chain, i)];
  var signature = txField(block, chain, i, 'signature').val();
  if (!publicKey || !signature) return false;
  try {
    var md = digestFor(
      block + '-' + i,
      txField(block, chain, i, 'value').val(),
      txField(block, chain, i, 'from').val(),
      txField(block, chain, i, 'to').val()
    );
    return publicKey.verify(md.digest().bytes(), forge.util.decode64(signature));
  } catch (e) {
    return false;
  }
}

function refreshSignatureChecks(block, chain) {
  var all = true, n = countTxs(block, chain);
  for (var i = 0; i < n; i++) {
    var ok = verifyTransaction(block, chain, i);
    if (!ok) all = false;
    txField(block, chain, i, 'sigcheck')
      .removeClass('text-muted text-success text-danger')
      .addClass(ok ? 'text-success' : 'text-danger')
      .text(ok ? '✔' : '✘');
  }
  return all;
}

/////////////////////////
// estado de bloques y cadenas
/////////////////////////
function updateState(block, chain) {
  var b = bid(block, chain);
  var powOk = $(b + 'pow').val().indexOf(pattern) === 0;
  var sigsOk = refreshSignatureChecks(block, chain);
  var valid = powOk && sigsOk;
  $(b + 'well').toggleClass('well-success', valid).toggleClass('well-error', !valid);
  $(b + 'status').text(valid ? 'Válido' : 'Inválido');
}

function updateHash(block, chain) {
  var b = bid(block, chain);
  var merkle = calculateMerkleRoot(readTxs(block, chain));
  $(b + 'merkleroot').val(merkle || 'N/A');
  var header = $(b + 'nonce').val() + merkle + getText(block, chain);
  $(b + 'pow').val(md5(header));
  $(b + 'hash').val(sha512(header));
  $(b + 'accumulatedhash').val(calculateAccumulatedHash(block, chain));
  updateState(block, chain);
}

// Recalcula desde 'block' hasta el final: cada bloque hereda el hash del anterior
function updateChain(block, chain) {
  for (var x = block; x <= BLOCKS; x++) {
    if (x > 1) $(bid(x, chain) + 'previous').val($(bid(x - 1, chain) + 'hash').val());
    updateHash(x, chain);
  }
  checkPeerStatus(chain);
  checkConsensus();
  calcularSaldos();
}

function checkPeerStatus(chain) {
  var allValid = true;
  for (var block = 1; block <= BLOCKS; block++) {
    if (!$(bid(block, chain) + 'well').hasClass('well-success')) { allValid = false; break; }
  }
  var summary = $('#peer' + chain + 'summary');
  if (allValid) {
    summary.removeClass('alert-danger').addClass('alert alert-success')
      .text('Todos los bloques del Peer ' + peerName(chain) + ' están correctamente minados ✅');
  } else {
    summary.removeClass('alert-success').addClass('alert alert-danger')
      .text('Hay bloques inválidos en el Peer ' + peerName(chain) + ' ⚠️');
  }
}

function checkConsensus() {
  var panel = $('#consensusStatus');
  if (!panel.length) return;
  var html = '';
  for (var i = 1; i <= BLOCKS; i++) {
    var h = [];
    for (var c = 1; c <= PEERS; c++) h.push($(bid(i, c) + 'hash').val());
    var same = h[0] !== '' && h[0] === h[1] && h[1] === h[2];
    html += '<div class="consensus-row ' + (same ? 'ok' : 'bad') + '"><b>Bloque ' + i + '</b><span>' +
      (same ? 'Consenso' : 'Divergencia') + '</span>';
    if (!same) {
      var d = [];
      if (h[0] !== h[1]) d.push('A ≠ B');
      if (h[0] !== h[2]) d.push('A ≠ C');
      if (h[1] !== h[2]) d.push('B ≠ C');
      html += '<small>' + d.join(' · ') + '</small>';
    }
    html += '</div>';
  }
  panel.html(html);
}

/////////////////////////
// minería
/////////////////////////
function mine(block, chain, isChain) {
  var n = countTxs(block, chain);
  if (n !== TX_PER_BLOCK) {
    alert('El bloque ' + block + ' de la cadena ' + peerName(chain) + ' debe tener exactamente ' +
      TX_PER_BLOCK + ' transacciones para minar. Actualmente tiene ' + n + '.');
    return false;
  }
  var merkle = calculateMerkleRoot(readTxs(block, chain));
  var text = getText(block, chain);
  for (var nonce = 0; nonce <= maximumNonce; nonce++) {
    if (md5(nonce + merkle + text).indexOf(pattern) === 0) {
      $(bid(block, chain) + 'nonce').val(nonce);
      updateHash(block, chain);
      if (isChain) updateChain(block + 1, chain); // los bloques siguientes heredan el nuevo hash
      return true;
    }
  }
  return false;
}

// Mina todos los bloques de todos los peers, uno tras otro
function mineAll(done) {
  var jobs = [];
  for (var c = 1; c <= PEERS; c++) for (var b = 1; b <= BLOCKS; b++) jobs.push([b, c]);
  (function next() {
    var job = jobs.shift();
    if (!job) { if (done) done(); return; }
    mine(job[0], job[1], true);
    setTimeout(next, 10);
  })();
}

/////////////////////////
// conversión USD → COP, saldos
/////////////////////////
function getExchangeRate() {
  var rate = parseFloat($('#exchangeRateInput').val());
  return isNaN(rate) || rate <= 0 ? 500 : rate;
}

function formatCOP(usd) {
  var cop = Math.round(usd * getExchangeRate());
  return (cop < 0 ? '-' : '') + '$' + Math.abs(cop).toLocaleString('es-CO') + ' COP';
}

function updateCOPValues(block, chain) {
  var b = bid(block, chain);
  $(b + 'coinbasevalue-cop').text(formatCOP(parseFloat($(b + 'coinbasevalue').val()) || 0));
  var n = countTxs(block, chain);
  for (var i = 0; i < n; i++) {
    var val = parseFloat(txField(block, chain, i, 'value').val()) || 0;
    $(b + 'tx' + i + 'value-cop').text(formatCOP(val));
  }
}

function calcularSaldos() {
  var body = $('#balanceTableBody');
  if (!body.length) return;
  var balances = {}, chain, block, i;
  function add(chain, user, amount) { balances[chain][user] = (balances[chain][user] || 0) + amount; }

  for (chain = 1; chain <= PEERS; chain++) {
    balances[chain] = {};
    for (block = 1; block <= BLOCKS; block++) {
      var b = bid(block, chain);
      add(chain, $(b + 'coinbaseto').val(), parseFloat($(b + 'coinbasevalue').val()) || 0);
      var n = countTxs(block, chain);
      for (i = 0; i < n; i++) {
        var val = parseFloat(txField(block, chain, i, 'value').val()) || 0;
        add(chain, txField(block, chain, i, 'from').val(), -val);
        add(chain, txField(block, chain, i, 'to').val(), val);
      }
    }
  }

  body.empty();
  for (chain = 1; chain <= PEERS; chain++) {
    Object.keys(balances[chain]).forEach(function (user) {
      var saldo = balances[chain][user];
      var real = getRealName(user);
      body.append($('<tr>')
        .append($('<td>').text('Peer ' + peerName(chain)))
        .append($('<td>').text(real ? user + ' (' + real + ')' : user))
        .append($('<td>')
          .append($('<span class="saldo-usd">').text((saldo < 0 ? '-' : '') + '$' + Math.abs(saldo).toFixed(2) + ' USD'))
          .append('<br>')
          .append($('<span class="text-muted">').text(formatCOP(saldo)))));
    });
  }
}

/////////////////////////
// eventos e inicialización
/////////////////////////
function setupBlock(block, chain) {
  var b = bid(block, chain);
  var recalc = function () { updateChain(block, chain); };

  $(b + 'number').on('input', recalc);
  $(b + 'nonce').on('input', recalc);
  $(b + 'coinbaseto').on('input', recalc);
  $(b + 'coinbasevalue').on('input', function () { recalc(); updateCOPValues(block, chain); });

  var n = countTxs(block, chain);
  for (var i = 0; i < n; i++) {
    txField(block, chain, i, 'value').on('input', function () { recalc(); updateCOPValues(block, chain); });
    txField(block, chain, i, 'from').on('input', recalc);
    txField(block, chain, i, 'to').on('input', recalc);
  }

  $(b + 'mineButton').on('click', function (e) {
    e.preventDefault();
    var l = Ladda.create(this);
    l.start();
    setTimeout(function () { mine(block, chain, true); l.stop(); }, 250);
  });

  updateCOPValues(block, chain);
}

function initCoinbasePage() {
  var chain, block;
  for (chain = 1; chain <= PEERS; chain++) pseudonymizeChain(chain);
  for (chain = 1; chain <= PEERS; chain++) for (block = 1; block <= BLOCKS; block++) signBlock(block, chain);
  for (chain = 1; chain <= PEERS; chain++) for (block = 1; block <= BLOCKS; block++) setupBlock(block, chain);

  $('#exchangeRateInput').on('input', function () {
    for (var c = 1; c <= PEERS; c++) for (var b = 1; b <= BLOCKS; b++) updateCOPValues(b, c);
    calcularSaldos();
  });

  for (chain = 1; chain <= PEERS; chain++) updateChain(1, chain);
  mineAll(function () {
    checkConsensus();
    $('#initStatus').hide();
  });
}