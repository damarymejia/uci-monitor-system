import { useEffect, useState, useRef } from "react";

import {
  LineChart,
  Line,
  ResponsiveContainer,
} from "recharts";

export default function App() {

  // =========================
  // VARIABLES Y ESTADOS
  // =========================

  const [heartRate, setHeartRate] = useState(78);
  const [spo2, setSpo2] = useState(98);
  const [temperature, setTemperature] = useState(36.5);
  const [systolic, setSystolic] = useState(120);
  const [diastolic] = useState(80);

  // Botón manual de alerta (Prioridad Máxima)
  const [manualEmergency, setManualEmergency] = useState(false);

  const [fsm, setFsm] = useState("NORMAL");
  const [logs, setLogs] = useState(["SISTEMA UCI: Inicializado. Monitoreo activo."]);
  const [activeFlow, setActiveFlow] = useState("");
  const [ecgData, setEcgData] = useState([]);

  // Referencias para el control de audio de la alarma
  const audioCtxRef = useRef(null);
  const alarmIntervalRef = useRef(null);

  // Referencias para comprobar variaciones en las entradas
  const prevValuesRef = useRef({ heartRate: 78, spo2: 98, temperature: 36.5, systolic: 120, manualEmergency: false });

  // =========================
  // CONTROL DE AUDIO (ALARMA SONORA)
  // =========================

  const startAlarmSound = () => {
    if (alarmIntervalRef.current) return;
    if (!audioCtxRef.current) {
      audioCtxRef.current = new (window.AudioContext || window.webkitAudioContext)();
    }

    alarmIntervalRef.current = setInterval(() => {
      if (!audioCtxRef.current || audioCtxRef.current.state === "suspended") {
        audioCtxRef.current?.resume();
      }
      try {
        const osc = audioCtxRef.current.createOscillator();
        const gain = audioCtxRef.current.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(880, audioCtxRef.current.currentTime);
        gain.gain.setValueAtTime(0.15, audioCtxRef.current.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, audioCtxRef.current.currentTime + 0.25);
        osc.connect(gain);
        gain.connect(audioCtxRef.current.destination);
        osc.start();
        osc.stop(audioCtxRef.current.currentTime + 0.25);
      } catch (error) {
        console.error("Audio error:", error);
      }
    }, 500);
  };

  const stopAlarmSound = () => {
    if (alarmIntervalRef.current) {
      clearInterval(alarmIntervalRef.current);
      alarmIntervalRef.current = null;
    }
  };

  useEffect(() => {
    return () => stopAlarmSound();
  }, []);

  useEffect(() => {
    if (fsm === "CRÍTICO" || fsm === "CRÍTICO (MÁX. PRIORIDAD)") {
      startAlarmSound();
    } else {
      stopAlarmSound();
    }
  }, [fsm]);

  // =========================
  // ECG DINÁMICO
  // =========================

  useEffect(() => {
    const interval = setInterval(() => {
      let amplitude = 50;
      if (heartRate < 45) amplitude = 20;
      if (heartRate > 140) amplitude = 80;

      setEcgData((prev) => {
        const next = [
          ...prev,
          { value: Math.sin(Date.now() / 80) * amplitude + Math.random() * 10 + 50 },
        ];
        if (next.length > 40) next.shift();
        return next;
      });
    }, 120);
    return () => clearInterval(interval);
  }, [heartRate]);

  // =========================
  // LOGICA DE INTERRUPCIONES (ENFOQUE CLÍNICO)
  // =========================

  useEffect(() => {
    analyzeSystem();
  }, [heartRate, spo2, temperature, systolic, manualEmergency]);

  const addLog = (message) => {
    setLogs((prev) => [
      "[" + new Date().toLocaleTimeString() + "] " + message,
      ...prev,
    ]);
  };

  const analyzeSystem = () => {
    const prev = prevValuesRef.current;
    let localFsm = "NORMAL";
    let logMsg = "";

    // 1. EVALUAR ENTRADA CAMBIANTE Y REGISTRAR EVENTO CLÍNICO EXCLUSIVAMENTE
    if (manualEmergency !== prev.manualEmergency) {
      logMsg = manualEmergency 
        ? "ALERTA MANUAL: Botón de emergencia médica activado por el personal." 
        : "AVISO: Emergencia manual desactivada. Retornando a monitoreo regular.";
    } else if (heartRate !== prev.heartRate) {
      if (heartRate < 40 || heartRate > 140) {
        logMsg = `CRÍTICO: Frecuencia cardíaca fuera de rango nominal (${heartRate} bpm). Alarma sonora activa.`;
      } else {
        logMsg = `Frecuencia cardíaca dentro del rango seguro: ${heartRate} bpm.`;
      }
    } else if (spo2 !== prev.spo2) {
      if (spo2 < 90) {
        logMsg = `ALERTA: Desaturación de oxígeno detectada (${spo2}%). Flujo de soporte aumentado automáticamente.`;
      } else {
        logMsg = `Saturación de oxígeno normal: ${spo2}%.`;
      }
    } else if (systolic !== prev.systolic) {
      if (systolic > 140 || systolic < 90) {
        logMsg = `ALERTA: Alteración en la presión arterial sistólica (${systolic} mmHg). Verificar paciente.`;
      } else {
        logMsg = `Presión arterial controlada: ${systolic}/${diastolic} mmHg.`;
      }
    } else if (temperature !== prev.temperature) {
      if (temperature > 38.0 || temperature < 35.5) {
        logMsg = `ALERTA: Cambio inusual en la temperatura corporal (${temperature} °C). Riesgo de anomalía térmica.`;
      } else {
        logMsg = `Temperatura dentro del límite estable: ${temperature} °C.`;
      }
    }

    // 2. JERARQUÍA DE CONTROL DE LA MÁQUINA DE ESTADOS
    if (manualEmergency) {
      localFsm = "CRÍTICO (MÁX. PRIORIDAD)";
    } else if (heartRate < 40 || heartRate > 140) {
      localFsm = "CRÍTICO";
    } else if (spo2 < 90) {
      localFsm = "ALERTA";
    } else if (systolic > 140 || systolic < 90) {
      localFsm = "ALERTA";
    } else if (temperature > 38.0 || temperature < 35.5) {
      localFsm = "ALERTA";
    } else {
      localFsm = "NORMAL";
    }

    // 3. ENVIAR CAMBIOS A LA CONSOLA DE INTERRUPCIONES
    if (logMsg) {
      addLog(logMsg);
      
      if (localFsm !== fsm) {
        addLog(`CAMBIO DE ESTADO MÉDICO: El paciente pasó a estado ${localFsm}`);
        triggerHardwareFlow();
      }
    }

    setFsm(localFsm);
    prevValuesRef.current = { heartRate, spo2, temperature, systolic, manualEmergency };
  };

  const triggerHardwareFlow = async () => {
    const steps = ["ADC", "RAM", "CPU", "ROM", "GPIO"];
    for (const step of steps) {
      setActiveFlow(step);
      await new Promise((resolve) => setTimeout(resolve, 150));
    }
    setActiveFlow("");
  };

  const getFSMColor = () => {
    switch (fsm) {
      case "NORMAL": return "border-green-500 text-green-400 bg-green-500/5";
      case "ALERTA": return "border-yellow-500 text-yellow-400 bg-yellow-500/5";
      case "CRÍTICO": return "border-red-500 text-red-500 bg-red-500/5 animate-pulse";
      case "CRÍTICO (MÁX. PRIORIDAD)": return "border-red-600 text-red-400 bg-red-950/40 border-dashed animate-pulse";
      default: return "border-gray-500 text-gray-400";
    }
  };

  const Card = ({ title, value, unit, children }) => (
    <div className="bg-[#111827] border border-slate-800 rounded-2xl p-5 shadow-xl transition-all duration-300 hover:border-slate-700">
      <div className="flex items-center justify-between mb-4">
        <div>
          <p className="text-slate-400 text-xs uppercase tracking-widest font-mono">{title}</p>
          <h2 className="text-4xl font-bold mt-2 font-mono tracking-tight">{value}</h2>
          <p className="text-slate-500 text-xs mt-1">{unit}</p>
        </div>
      </div>
      {children}
    </div>
  );

  return (
    <div className="min-h-screen bg-[#020617] text-white p-8 font-sans selection:bg-cyan-500 selection:text-black">

      {/* HEADER */}
      <div className="flex flex-col md:flex-row items-start md:items-center justify-between mb-10 gap-6">
        <div>
          <h1 className="text-4xl font-black tracking-wider text-transparent bg-clip-text bg-gradient-to-r from-white to-slate-400">
            Sistema de monitoreo hospitalario de UCI
          </h1>
          <p className="text-slate-400 text-sm mt-1 font-mono">
            Arquitectura Harvard + FSM + Jerarquía de IRQ (Especificación Técnica)
          </p>
        </div>

        <div className="flex items-center gap-4">
          <button
            onClick={() => setManualEmergency(!manualEmergency)}
            className={`px-5 py-3 rounded-xl font-bold font-mono text-xs tracking-wider transition-all duration-200 border uppercase ${
              manualEmergency 
                ? "bg-red-600 text-white border-red-500 shadow-lg shadow-red-600/30 animate-pulse" 
                : "bg-slate-900 text-red-500 border-red-900/40 hover:bg-red-950/20"
            }`}
          >
            {manualEmergency ? "Desactivar Alerta Directa" : "Gatillar Alerta Manual"}
          </button>

          <div className={`border-2 px-6 py-3 rounded-xl min-w-[200px] transition-all duration-300 ${getFSMColor()}`}>
            <p className="text-[10px] uppercase tracking-widest text-slate-400 font-mono">Estado Actual Paciente</p>
            <h2 className="text-xl font-black mt-0.5 tracking-wide">{fsm}</h2>
          </div>
        </div>
      </div>

      {/* TARJETAS DE SENSORES */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
        <Card title="Frecuencia Cardíaca" value={heartRate} unit="bpm (Latidos por Minuto)">
          <input type="range" min="25" max="170" value={heartRate} disabled={manualEmergency} onChange={(e) => setHeartRate(Number(e.target.value))} className="w-full mt-4 accent-cyan-400 disabled:opacity-30" />
        </Card>

        <Card title="Saturación O2" value={`${spo2}%`} unit="SpO2 (Porcentaje de Oxígeno)">
          <input type="range" min="65" max="100" value={spo2} disabled={manualEmergency} onChange={(e) => setSpo2(Number(e.target.value))} className="w-full mt-4 accent-cyan-400 disabled:opacity-30" />
        </Card>

        <Card title="Temperatura" value={`${temperature} °C`} unit="Grados Celsius">
          <input type="range" min="34" max="41" step="0.1" value={temperature} disabled={manualEmergency} onChange={(e) => setTemperature(Number(e.target.value))} className="w-full mt-4 accent-cyan-400 disabled:opacity-30" />
        </Card>

        <Card title="Presión Arterial" value={`${systolic}/${diastolic}`} unit="mmHg (Milímetros de Mercurio)">
          <input type="range" min="70" max="190" value={systolic} disabled={manualEmergency} onChange={(e) => setSystolic(Number(e.target.value))} className="w-full mt-4 accent-cyan-400 disabled:opacity-30" />
        </Card>
      </div>

      {/* SECCIÓN CENTRAL TRIPLE */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mt-8">

        {/* 1. ECG TIEMPO REAL */}
        <div className="bg-[#111827] border border-slate-800 rounded-2xl p-6 h-[380px] flex flex-col justify-between shadow-xl">
          <div>
            <div className="flex items-center justify-between mb-2">
              <h2 className="text-xl font-bold tracking-wide">ECG Tiempo Real</h2>
              <div className="text-green-400 text-xs font-mono font-bold bg-green-500/10 px-2.5 py-1 rounded-md animate-pulse border border-green-500/20">ACTIVO</div>
            </div>
            <p className="text-slate-400 text-xs">Muestreo continuo de la señal cardíaca</p>
          </div>
          <div className="mt-4 flex-1 flex items-center">
            <ResponsiveContainer width="100%" height={240}>
              <LineChart data={ecgData}>
                <Line type="monotone" dataKey="value" stroke="#00ff88" dot={false} strokeWidth={2.5} isAnimationActive={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* 2. CONSOLA DE INTERRUPCIONES */}
        <div className="bg-black border border-slate-800 rounded-2xl p-6 h-[380px] flex flex-col shadow-2xl relative overflow-hidden">
          <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-green-500 to-emerald-400"></div>
          <h2 className="text-xl font-bold text-green-400 mb-4 font-mono tracking-wide">
            CONSOLA DE EVENTOS MÉDICOS
          </h2>
          <div className="flex-1 overflow-auto pr-1 font-mono text-[11px] space-y-2 scrollbar-thin scrollbar-thumb-slate-800">
            {logs.map((log, index) => (
              <p key={index} className="text-green-400/90 leading-relaxed tracking-normal border-l-2 border-green-500/30 pl-2">
                {log}
              </p>
            ))}
          </div>
        </div>

        {/* 3. MÁQUINA DE ESTADOS */}
        <div className="bg-[#111827] border border-slate-800 rounded-2xl p-6 h-[380px] flex flex-col justify-between shadow-xl">
          <div>
            <h2 className="text-xl font-bold tracking-wide mb-1">Evolución de Estados</h2>
            <p className="text-slate-400 text-xs">Lógica secuencial de criticidad</p>
          </div>
          <div className="space-y-3 flex-1 flex flex-col justify-center font-mono text-xs">
            <div className={`p-4 rounded-xl border text-center font-bold transition-all duration-300 ${fsm === "NORMAL" ? "border-green-500 bg-green-500/10 text-green-400 font-black scale-[1.02]" : "border-slate-800 text-slate-600 opacity-40"}`}>NORMAL (ZONA SEGURA)</div>
            <div className="text-center text-slate-700 font-bold font-sans">Aviso</div>
            <div className={`p-4 rounded-xl border text-center font-bold transition-all duration-300 ${fsm === "ALERTA" ? "border-yellow-500 bg-yellow-500/10 text-yellow-400 font-black scale-[1.02]" : "border-slate-800 text-slate-600 opacity-40"}`}>ALERTA (MODERADO)</div>
            <div className="text-center text-slate-700 font-bold font-sans">Urgencia</div>
            <div className={`p-4 rounded-xl border text-center font-bold transition-all duration-300 ${fsm === "CRÍTICO" || fsm === "CRÍTICO (MÁX. PRIORIDAD)" ? "border-red-500 bg-red-500/10 text-red-400 font-black scale-[1.02]" : "border-slate-800 text-slate-600 opacity-40"}`}>CRÍTICO (LÍMITES SUPERADOS)</div>
          </div>
        </div>

      </div>

      {/* ARQUITECTURA HARVARD */}
      <div className="bg-[#111827] border border-slate-800 rounded-2xl p-8 mt-8 shadow-xl">
        <h2 className="text-2xl font-bold mb-2">Buses e Infraestructura Hardware</h2>
        <p className="text-slate-400 text-xs mb-8 font-mono">Simulación de transferencia en ciclos de instrucción separados</p>
        <div className="flex flex-col md:flex-row items-center justify-between gap-4">
          <div className={`w-full md:w-40 h-28 rounded-2xl border flex flex-col items-center justify-center transition-all duration-300 ${activeFlow === "ADC" ? "border-cyan-400 bg-cyan-400/10 scale-105" : "border-slate-800 bg-slate-900/50 text-slate-400"}`}><p className="font-bold text-xs font-mono">ADC PERIFÉRICO</p></div>
          <div className="text-slate-700 text-2xl hidden md:block">A</div>
          <div className={`w-full md:w-40 h-28 rounded-2xl border flex flex-col items-center justify-center transition-all duration-300 ${activeFlow === "RAM" ? "border-purple-400 bg-purple-400/10 scale-105" : "border-slate-800 bg-slate-900/50 text-slate-400"}`}><p className="font-bold text-xs font-mono">BUS DATOS (RAM)</p></div>
          <div className="text-slate-700 text-2xl hidden md:block">B</div>
          <div className={`w-full md:w-40 h-28 rounded-2xl border flex flex-col items-center justify-center transition-all duration-300 ${activeFlow === "CPU" ? "border-red-400 bg-red-400/10 scale-105" : "border-slate-800 bg-slate-900/50 text-slate-400"}`}><p className="font-bold text-xs font-mono">CPU / ALU CORE</p></div>
          <div className="text-slate-700 text-2xl hidden md:block">C</div>
          <div className={`w-full md:w-40 h-28 rounded-2xl border flex flex-col items-center justify-center transition-all duration-300 ${activeFlow === "ROM" ? "border-green-400 bg-green-400/10 scale-105" : "border-slate-800 bg-slate-900/50 text-slate-400"}`}><p className="font-bold text-xs font-mono">BUS INSTRUCC. (ROM)</p></div>
          <div className="text-slate-700 text-2xl hidden md:block">D</div>
          <div className={`w-full md:w-40 h-28 rounded-2xl border flex flex-col items-center justify-center transition-all duration-300 ${activeFlow === "GPIO" ? "border-yellow-400 bg-yellow-400/10 scale-105" : "border-slate-800 bg-slate-900/50 text-slate-400"}`}><p className="font-bold text-xs font-mono">GPIO SALIDA</p></div>
        </div>
      </div>

    </div>
  );
}