'use strict';
const { parentPort, workerData } = require('node:worker_threads');
const { argon2idRaw } = require('./argon2id');
const d = workerData;
parentPort.postMessage(argon2idRaw({ password: Buffer.from(d.password), salt: Buffer.from(d.salt), m: d.m, t: d.t, p: d.p, tagLength: d.tagLength }));
