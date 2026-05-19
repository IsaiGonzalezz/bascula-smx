const { SerialPort } = require('serialport');
const { RegexParser } = require('@serialport/parser-regex');


// In-memory connection state
let activePort = null;
let activeParser = null;
let connectionState = {
  connected: false,
  portPath: null,
  baudRate: null,
  lastData: null,
  dataBuffer: [],
  error: null,
};

// ─── LIST AVAILABLE COM PORTS ────────────────────────────────────────────────
const listPorts = async (req, res) => {
  try {
    const ports = await SerialPort.list();
    const formatted = ports.map((p) => ({
      path: p.path,
      manufacturer: p.manufacturer || 'Desconocido',
      serialNumber: p.serialNumber || null,
      vendorId: p.vendorId || null,
      productId: p.productId || null,
    }));
    res.json({ success: true, ports: formatted });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// ─── CONNECT TO A COM PORT ────────────────────────────────────────────────────
const connectPort = (req, res) => {
  const { path, baudRate = 9600 } = req.body;

  if (!path) {
    return res.status(400).json({ success: false, message: 'Se requiere el parámetro "path".' });
  }

  if (activePort && activePort.isOpen) {
    return res.status(409).json({
      success: false,
      message: `Ya conectado a ${connectionState.portPath}. Desconéctate primero.`,
    });
  }

  try {
    activePort = new SerialPort({ path, baudRate: parseInt(baudRate), autoOpen: false });

    activePort.open((err) => {
      if (err) {
        connectionState = { connected: false, portPath: null, baudRate: null, lastData: null, dataBuffer: [], error: err.message };
        return res.status(500).json({ success: false, message: `Error al abrir puerto: ${err.message}` });
      }

      //PRUEBAAAAAAAAAAAAAAAAAA

      //activePort.on('data', (data) => {
      //    console.log("⚡ RAW DATA:", data.toString('hex'), " -> ", data.toString('utf8'));
      //});

      activeParser = activePort.pipe(new RegexParser({ regex: /[\x04]/ }));

      connectionState = {
        connected: true,
        portPath: path,
        baudRate: parseInt(baudRate),
        lastData: null,
        dataBuffer: [],
        error: null,
      };

      // Parse incoming data from scale
      activeParser.on('data', (raw) => {
        const line = raw.toString().trim();
        if (!line) return;

        const parsed = parseScaleData(line);
        connectionState.lastData = parsed;
        connectionState.dataBuffer.unshift(parsed); // newest first
        if (connectionState.dataBuffer.length > 50) connectionState.dataBuffer.pop();
      });

      activePort.on('error', (portErr) => {
        connectionState.connected = false;
        connectionState.error = portErr.message;
      });

      activePort.on('close', () => {
        connectionState.connected = false;
        connectionState.portPath = null;
      });

      return res.json({ success: true, message: `Conectado a ${path} a ${baudRate} baudios.` });
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// ─── DISCONNECT FROM COM PORT ─────────────────────────────────────────────────
const disconnectPort = (req, res) => {
  if (!activePort || !activePort.isOpen) {
    return res.status(400).json({ success: false, message: 'No hay ninguna conexión activa.' });
  }

  activePort.close((err) => {
    activePort = null;
    activeParser = null;
    connectionState = { connected: false, portPath: null, baudRate: null, lastData: null, dataBuffer: [], error: null };

    if (err) {
      return res.status(500).json({ success: false, message: `Error al cerrar: ${err.message}` });
    }
    res.json({ success: true, message: 'Desconectado exitosamente.' });
  });
};

// ─── GET CONNECTION STATUS ────────────────────────────────────────────────────
const getStatus = (req, res) => {
  res.json({ success: true, status: connectionState });
};

// ─── GET LATEST DATA ──────────────────────────────────────────────────────────
const getData = (req, res) => {
  res.json({
    success: true,
    lastData: connectionState.lastData,
    buffer: connectionState.dataBuffer,
  });
};

// ─── SEND COMMAND TO SCALE   ────────────────────────────────────────────
const sendCommand = (req, res) => {
  const { comando } = req.body;
  console.log("📤 INTENTANDO ENVIAR COMANDO:", JSON.stringify(comando)); // <--- AGREGA ESTO
  if (!activePort || !activePort.isOpen) {
      return res.status(400).json({ success: false, message: 'Báscula no conectada.' });
  }
  if (!comando) {
      return res.status(400).json({ success: false, message: 'Comando no especificado.' });
  }

  activePort.write(comando, (err) => {
      if (err) {
          return res.status(500).json({ success: false, message: `Error enviando comando: ${err.message}` });
      }
      res.json({ success: true, message: `Comando enviado exitosamente.` });
  });
};

// ─── HELPER: PARSE SCALE DATA ─────────────────────────────────────────────────
function parseScaleData(raw) {
    let weight = null;
    let cleanRaw = raw;

    // 1. Buscamos lo que hay entre STX (02) y ETX (03)
    const match = raw.match(/\x02(.*?)\x03/);

    if (match && match[1]) {
        const payload = match[1]; // Trae algo como "2   12450" o "2 1450"

        // 2. Usamos Regex para extraer SOLO la secuencia de números 
        // Ignoramos el primer dígito (estado) y buscamos el grupo de números principal
        // Esta regex busca números que pueden tener espacios antes
        const numberMatch = payload.substring(1).match(/(-?\d+)/);

        if (numberMatch) {
            cleanRaw = numberMatch[1];
            weight = parseFloat(cleanRaw);

            // 3. AJUSTE DE ESCALA (Calibración)
            // Si el display dice 1450 y eso son 1.450 kg, dividimos entre 1000
            // Según tus pruebas: si 1450 es lo que ves, lo dejamos directo.
            // Pero si quieres que coincida con el display:
            weight = weight; 
        }
    } else {
        // Limpieza de emergencia por si la trama viene rota
        cleanRaw = raw.replace(/[^\d]/g, '').slice(0, 6);
        weight = parseFloat(cleanRaw) || null;
    }

    return {
        raw: cleanRaw,
        weight: weight,
        unit: 'kg',
        timestamp: new Date().toISOString(),
        flags: {}
    };
}


module.exports = { listPorts, connectPort, disconnectPort, getStatus, getData, sendCommand };