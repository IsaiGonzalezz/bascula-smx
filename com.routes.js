const express = require('express');
const router = express.Router();
const comController = require('./com.controller');

// El radar base
router.get('/status', comController.getStatus);

// Manejo de puertos físicos
router.get('/puertos', comController.listPorts);
router.post('/conectar', comController.connectPort);
router.post('/desconectar', comController.disconnectPort);

// Flujo de datos y comandos
router.get('/datos', comController.getData);
router.post('/comando', comController.sendCommand);

module.exports = router;