const express = require('express');
const cors = require('cors');
const comRoutes = require('./com.routes');

const app = express();
const PORT = 4000;

// Configuración global para permitir peticiones desde tu React
app.use(cors());
app.use(express.json());

// Montar las rutas del controlador serial
app.use('/api/com', comRoutes);

// Iniciar servidor
app.listen(PORT, () => {
    console.log(`===========================================`);
    console.log(`Agente Local de SIAUMEX iniciado`);
    console.log(`Escuchando en http://localhost:${PORT}`);
    console.log(`===========================================`);
});