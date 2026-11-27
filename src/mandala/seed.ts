import { Anillo, Mandala, MandalaCasilla, MandalaPilar } from './types';

// Contenido inicial: el Mandala de diciembre 2026 armado con Juan (00_DIRECCION/mandala_y_diana_dic2026.*).
// Se usa solo si settings/mandala todavía no existe; con la primera edición se guarda.

type CasillaSeed = string | { texto: string; tareas?: [string, Anillo][] };

const pilar = (id: string, nombre: string, color: string, casillas: CasillaSeed[]): MandalaPilar => ({
  id,
  nombre,
  color,
  casillas: casillas.map((c, i): MandalaCasilla => {
    const s = typeof c === 'string' ? { texto: c } : c;
    return {
      id: `${id}-${i + 1}`,
      texto: s.texto,
      listoCuando: '',
      estado: 'sin_empezar',
      notas: '',
      tareas: (s.tareas || []).map(([texto, anillo], j) => ({ id: `${id}-${i + 1}-t${j + 1}`, texto, hecha: false, anillo })),
    };
  }),
});

export const MANDALA_SEED: Mandala = {
  mes: '2026-12',
  objetivo: 'USD 3.000/mes · 5 PAF + 2 webs',
  pilarDeHoy: null,
  pilares: [
    pilar('marca', 'Marca .CERO', '#b197fc', [
      { texto: 'Instagram .CERO activo', tareas: [['Instagram .CERO activo', 'mes']] },
      'Mensaje: lo hacemos por vos', 'Guías gratuitas útiles',
      'Calendario de contenido fijo', 'Google .CERO completo', 'Casos reales con permiso',
      'Testimonios reales', 'PAF aplicado a .CERO',
    ]),
    pilar('oferta', 'Oferta PAF', '#74c0fc', [
      'PAF a USD 550/mes',
      { texto: 'Terminar Adquisición (A)', tareas: [['Terminar A y F', 'mes']] },
      'Terminar Conversión (F)', 'Promesa en 1 frase', 'Resultado medible por etapa',
      { texto: 'Caso David documentado', tareas: [['Caso David: el antes', 'mes']] },
      { texto: 'Propuesta modelo única', tareas: [['Propuesta PAF USD 550', 'semana']] },
      'Qué incluye y qué no',
    ]),
    pilar('sistemas', 'Sistemas y CRM', '#66d9e8', [
      'CRM con la semana real', 'Pipeline de ventas claro', 'Alta automática andando',
      'Portal sin errores', 'Plantillas listas', 'Todo en una carpeta',
      'Herramientas a costo cero',
      { texto: 'Ingresos por cliente', tareas: [['Ingresos en el CRM', 'mes']] },
    ]),
    pilar('captacion', 'Captación', '#ffd43b', [
      { texto: 'PAF a ex clientes web', tareas: [['Lista de ex clientes web', 'hoy'], ['Escribir a ex clientes web', 'semana']] },
      '1 canal principal fijo', 'Lista de estudios objetivo',
      { texto: 'Auto auditoría como gancho', tareas: [['Ofrecer 10 auto auditorías', 'semana']] },
      { texto: 'Guion de reunión probado', tareas: [['Guion de reunión', 'semana']] },
      'Seguimiento con fecha', 'Pedir referidos siempre',
      { texto: 'Medir tasa de cierre', tareas: [['Cerrar 2 PAF nuevos', 'mes']] },
    ]),
    pilar('entrega', 'Entrega sin fallas', '#8ce99a', [
      { texto: 'Checklist por etapa', tareas: [['Checklist por etapa', 'mes']] },
      'Mismas métricas para todos', 'Informe mensual modelo',
      'Base estratégica al día', 'Onboarding sin huecos', 'Tiempos fijos por paso',
      'Portal que guía al estudio', 'Capacidad: 5 PAF a la vez',
    ]),
    pilar('equipo', 'Equipo', '#ffc078', [
      { texto: 'Lauri 30% de cada PAF', tareas: [['Confirmar 70/30 con Lauri', 'semana']] },
      'Roles claros Juan y Lauri', 'Lauri con guía propia',
      'Reunión semanal corta', 'Lauri mide su parte', 'Contenido sin depender de Juan',
      'Delegar lo repetitivo', 'Calendario compartido',
    ]),
    pilar('ingresos', 'Ingresos', '#ff8787', [
      'Meta USD 3.000/mes', 'USD 385 por PAF',
      { texto: '5 PAF activos', tareas: [['Escribir a David: fecha de pago', 'hoy'], ['David pagando y arrancado', 'mes']] },
      { texto: '2 webs por mes', tareas: [['Vender 2 webs', 'mes']] },
      { texto: 'Web exterior USD 600', tareas: [['Fijar precios de webs', 'hoy']] },
      'Web Argentina ARS 600.000',
      { texto: 'Mantenimiento USD 50/mes', tareas: [['3 mantenimientos', 'mes']] },
      'Arranca solo con pago',
    ]),
    pilar('foco', 'Juan · Foco', '#adb5bd', [
      '1 frente por día', 'Bloques fijos de venta',
      { texto: 'Revisión semanal 30 min', tareas: [['Revisión del viernes', 'semana']] },
      'Decir no al ruido', 'Papel antes que pantalla', 'Horario de corte',
      'Descanso real', 'Formación aplicada',
    ]),
  ],
};
