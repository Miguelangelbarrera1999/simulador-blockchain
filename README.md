# Simulador Blockchain

Simulador web de una blockchain con moneda local, desarrollado como proyecto académico de criptología. Reúne en una sola interfaz transacciones firmadas con RSA, bloques encadenados con SHA-512, Proof of Work, Merkle Root y consenso entre tres peers, todo ejecutándose en el navegador.

![Inicio](public/docs/img/inicio.png)

> Proyecto derivado de [blockchain-demo](https://github.com/anders94/blockchain-demo) de Anders Brownworth (MIT). Consulta la sección [Créditos](#créditos-y-licencia) para ver qué viene del original y qué es aporte propio.

## Qué hace

- **Bloques encadenados**: cada bloque guarda el hash SHA-512 del anterior, por lo que alterar un dato invalida todo lo que sigue.
- **Proof of Work**: búsqueda de un nonce cuyo MD5 comienza con tres ceros.
- **Merkle Root**: las 16 transacciones de cada bloque se resumen en una sola raíz hash.
- **Firmas RSA**: cada transacción se firma una vez con la clave de su emisor (RSA 1024 bits, [node-forge](https://github.com/digitalbazaar/forge)) y después se verifica contra esa firma guardada.
- **Tres peers y consenso**: tres copias de la cadena de 5 bloques; el panel de consenso muestra en qué bloque divergen.
- **Seudónimos y saldos**: los usuarios aparecen como `user-xxxx`, con saldos por peer y conversión USD → COP con tasa editable.

![Simulador](public/docs/img/simulador.png)

## Cómo funciona un bloque

```
cabecera = nonce + merkleRoot + datosDelBloque
PoW      = MD5(cabecera)        debe comenzar por "000"
hash     = SHA-512(cabecera)    es el "hash anterior" del bloque siguiente
```

`datosDelBloque` es el número de bloque, el coinbase, el valor, el emisor y el receptor de cada transacción, y el hash anterior.

Flujo: **transacción → firma RSA → Merkle Root → Proof of Work → hash SHA-512 → cadena**.

Al cargar la página se asignan seudónimos, se firman las transacciones, y se minan los 15 bloques (3 peers × 5 bloques). Un bloque solo se muestra como válido si cumple el PoW **y** todas sus firmas verifican.

## Pruébalo: rompe el bloque 2

1. Abre el simulador y espera a que termine de inicializar.
2. En el bloque 2 del Peer B, cambia un monto.
3. Observa: la firma de esa transacción pasa a ✘, los bloques 2 a 5 del Peer B se ponen en rojo y el consenso diverge desde el bloque 2.

Re-minar no arregla una firma inválida (haría falta la clave privada del emisor). En cambio, el campo coinbase no está firmado: si lo editas y vuelves a minar los bloques siguientes, la cadena vuelve a validar.

![Bloque roto](public/docs/img/bloque-roto.png)

![Consenso](public/docs/img/consenso.png)

## Ejecutar

Requiere Node.js 18 o superior.

```bash
git clone https://github.com/Miguelangelbarrera1999/simulador-blockchain.git
cd simulador-blockchain
npm install
npm start
```

Abre <http://localhost:3000>.

Con Docker:

```bash
docker compose up -d
```

## Estructura

```
├── app.js                    # configuración de Express, i18n y rutas
├── bin/www                   # servidor HTTP
├── routes/index.js           # páginas permitidas: /, /hash, /block, /coinbase
├── views/                    # plantillas Pug
│   ├── coinbase.pug          # simulador principal
│   └── includes/coinbaseblock.pug
├── public/
│   ├── javascripts/blockchain.js   # lógica: bloques, PoW, Merkle, RSA, consenso, saldos
│   ├── stylesheets/blockchain.css  # tema oscuro
│   └── docs/informe.pdf            # informe técnico
├── locales/                  # es, en
├── Dockerfile
└── docker-compose.yml
```

## Tecnologías

Node.js · Express · Pug · jQuery · Bootstrap 3 · node-forge (RSA) · js-sha512 · blueimp-md5 · Docker

## Limitaciones

Es una herramienta educativa, no una criptomoneda real:

- MD5 se usa como función de Proof of Work por requisito del ejercicio; no es seguro como hash criptográfico.
- RSA de 1024 bits ya no se considera suficiente para uso real.
- Los peers son tres copias simuladas dentro de la misma página; no hay red ni comunicación entre nodos.
- Las claves se generan en el navegador y viven solo en memoria.
- El modelo es **seudónimo**, no anónimo: existe una correspondencia entre nombre real y seudónimo (visible en el registro de auditoría).
- No hay recompensa automática por minar: el coinbase se escribe a mano.

## Documentación

El informe técnico entregado con el proyecto (julio de 2025) está en
[`public/docs/informe.pdf`](public/docs/informe.pdf). Describe la versión
entregada; el código evolucionó después, así que algunas partes cambiaron:

| Informe (versión entregada) | Código actual |
|---|---|
| Firma RSA "simulada" | Firma RSA real con node-forge, verificada contra la firma guardada |
| Hash = SHA-512 de los datos + hash anterior | El hash también incluye el nonce y la raíz de Merkle |
| PoW "tres ceros" | El código entregado exigía en realidad `000f`; ahora exige `000` |
| "Anonimato" | Se denomina seudonimato (existe correspondencia nombre–seudónimo) |
| Botón del ojo reemplaza el dato | Solo muestra el nombre real, sin alterar el bloque |

Las páginas 20 a 52 del informe documentan `blockchain.js` y `coinbase.pug`
tal como estaban en la entrega.

## Créditos y licencia

Este proyecto es una obra derivada de [blockchain-demo](https://github.com/anders94/blockchain-demo) de [Anders Brownworth](http://andersbrownworth.com/), publicado bajo licencia MIT. Su [video introductorio](https://www.youtube.com/watch?v=_160oMzblY8) explica los conceptos base.

| Origen | Componentes |
|---|---|
| Proyecto original | Estructura Express + Pug, páginas Hash y Bloque, concepto de bloque, nonce y hash |
| Aporte propio | Coinbase, 16 transacciones por bloque, firmas RSA, Merkle Root, PoW con Merkle, hash acumulado, tres peers con consenso, seudónimos, saldos, conversión USD → COP, rediseño visual |

Distribuido bajo licencia MIT; consulta [LICENSE](LICENSE), que conserva el aviso de copyright original.

## Autor

Miguel Angel Barrera Tamayo · [GitHub](https://github.com/Miguelangelbarrera1999)

Desarrollado junto con Claudia Elena Sánchez Arenas & Nicol Valentina Barajas Rivera
