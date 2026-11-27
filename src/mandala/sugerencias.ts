// Tareas sugeridas por casilla (id de la casilla → tareas). En el pop-up aparecen como "+ tarea"
// para sumarlas con un toque; no se cargan solas. Si cambia el texto de una casilla, las sugeridas siguen por id.

export const SUGERENCIAS: Record<string, string[]> = {
  // Marca .CERO
  'marca-1': ['Definir 3 temas fijos de posteo', 'Armar los posts del mes con Lauri', 'Publicar 2 veces por semana'],
  'marca-2': ['Escribir la frase de .CERO en 1 línea', 'Ponerla en la bio de Instagram', 'Usarla en propuestas y WhatsApp'],
  'marca-3': ['Elegir 1 guía útil para estudios', 'Armar la guía en PDF', 'Ofrecerla en Instagram y en mensajes'],
  'marca-4': ['Definir días fijos de publicación', 'Cargar el mes en Contenido del CRM', 'Revisar el calendario cada lunes'],
  'marca-5': ['Completar el perfil de Google de .CERO', 'Subir fotos y servicios', 'Pedir la primera reseña'],
  'marca-6': ['Pedirle permiso a David para el caso', 'Pedirle permiso a Remodelante', 'Armar 1 caso en carrusel'],
  'marca-7': ['Pedir testimonio a 3 clientes web', 'Guardar los testimonios en una carpeta', 'Publicar 1 testimonio'],
  'marca-8': ['Retomar 05_PAF_PARA_CERO', 'Hacer el Kit de .CERO', 'Hacer el diagnóstico de .CERO'],

  // Oferta PAF
  'oferta-1': ['Poner USD 550 en la propuesta', 'Poner USD 550 en el CRM', 'Dejar el 70/30 por escrito'],
  'oferta-2': ['Listar los pasos de Adquisición', 'Escribir la guía de Adquisición', 'Probar Adquisición con un cliente'],
  'oferta-3': ['Listar los pasos de Conversión', 'Escribir la guía de Conversión', 'Probar Conversión con un cliente'],
  'oferta-4': ['Escribir 5 versiones de la promesa', 'Elegir 1 con Lauri', 'Ponerla en la propuesta y en Instagram'],
  'oferta-5': ['Definir 1 número por etapa', 'Sumar la medición al informe', 'Medir el antes en cada cliente'],
  'oferta-6': ['Juntar el antes de Adrede', 'Anotar qué se hizo cada mes', 'Armar el caso con resultados reales'],
  'oferta-7': ['Dejar 1 sola propuesta vigente', 'Pasar las versiones viejas a 90_ARCHIVO', 'Usarla en la próxima venta'],
  'oferta-8': ['Listar qué incluye PAF', 'Listar qué no incluye', 'Sumarlo a la propuesta'],

  // Sistemas y CRM
  'sistemas-1': ['Cargar la semana cada lunes', 'Mirar Hoy cada mañana', 'Cerrar el día en el CRM'],
  'sistemas-2': ['Cargar todas las oportunidades', 'Poner la etapa de cada una', 'Revisar el embudo cada viernes'],
  'sistemas-3': ['Probar el alta con Tally', 'Revisar que se copien las carpetas', 'Anotar qué falla'],
  'sistemas-4': ['Recorrer el portal como cliente', 'Anotar los errores', 'Corregir los 3 más graves'],
  'sistemas-5': ['Listar las plantillas que faltan', 'Armar la plantilla de informe', 'Armar el WhatsApp de entrega'],
  'sistemas-6': ['Revisar que todo esté en CERO_EMPRESA', 'Pasar lo suelto a 00_ENTRADA', 'Dejar de usar copias de OneDrive'],
  'sistemas-7': ['Listar las herramientas que se pagan', 'Dar de baja lo que no se usa', 'Revisar el cupo de Firestore'],
  'sistemas-8': ['Cargar cada cobro en Dinero', 'Anotar la parte de Lauri', 'Ver el total del mes'],

  // Captación
  'captacion-1': ['Lista de ex clientes web', 'Escribir el mensaje para ex clientes', 'Mandar 3 mensajes por día'],
  'captacion-2': ['Elegir 1 canal para el mes', 'Fijar cuántos contactos por día', 'Medir respuestas por semana'],
  'captacion-3': ['Armar lista de 20 estudios', 'Cargarlos en Prospección', 'Sumar 5 por semana'],
  'captacion-4': ['Revisar la auto auditoría', 'Ofrecerla en cada primer mensaje', 'Medir cuántos la completan'],
  'captacion-5': ['Escribir el guion de reunión', 'Probarlo en la próxima reunión', 'Anotar qué preguntas funcionan'],
  'captacion-6': ['Poner fecha de seguimiento a cada lead', 'Seguir a las 48 h', 'Revisar seguimientos cada mañana'],
  'captacion-7': ['Escribir el mensaje para pedir referidos', 'Pedir referidos a los clientes actuales', 'Pedirlo al cerrar cada venta'],
  'captacion-8': ['Contar reuniones del mes', 'Contar cierres del mes', 'Calcular la tasa de cierre'],

  // Entrega sin fallas
  'entrega-1': ['Checklist de Presencia', 'Checklist de Adquisición', 'Checklist de Conversión'],
  'entrega-2': ['Elegir 5 métricas fijas', 'Medirlas al arrancar cada cliente', 'Medirlas cada mes'],
  'entrega-3': ['Armar el modelo de informe', 'Tomar el de Remodelante como base', 'Usarlo con todos los clientes'],
  'entrega-4': ['Revisar la Base de Adrede', 'Actualizarla después de cada etapa'],
  'entrega-5': ['Recorrer el alta de punta a punta', 'Anotar dónde se traba el cliente', 'Armar el mensaje de bienvenida'],
  'entrega-6': ['Definir cuántos días lleva cada tema', 'Ponerlo en el plan del cliente', 'Avisar si algo se atrasa'],
  'entrega-7': ['Revisar qué ve el cliente al entrar', 'Dejar claro el próximo paso', 'Probarlo con David'],
  'entrega-8': ['Medir horas por cliente PAF', 'Ver cuántas horas tenés por semana', 'Definir qué hace Lauri y qué vos'],

  // Equipo
  'equipo-1': ['Hablar el 70/30 con Lauri', 'Dejarlo por escrito', 'Cargar su parte en Dinero'],
  'equipo-2': ['Listar qué hace Juan', 'Listar qué hace Lauri', 'Revisarlo juntos'],
  'equipo-3': ['Armar la guía de Lauri', 'Sumar ejemplos de posts aprobados', 'Revisarla con ella'],
  'equipo-4': ['Fijar día y hora con Lauri', 'Armar 3 preguntas fijas', 'Anotar los acuerdos en el CRM'],
  'equipo-5': ['Definir qué mide Lauri', 'Elegir dónde lo anota', 'Revisarlo cada mes'],
  'equipo-6': ['Pasarle a Lauri lo que necesita', 'Que Lauri proponga el calendario', 'Que Juan solo apruebe'],
  'equipo-7': ['Listar tareas repetitivas', 'Elegir 1 para delegar o automatizar', 'Probarlo 2 semanas'],
  'equipo-8': ['Elegir dónde se comparte', 'Cargar entregas y reuniones', 'Revisarlo juntos los lunes'],

  // Ingresos
  'ingresos-1': ['Anotar el ingreso de noviembre', 'Ver cuánto falta para 3.000', 'Revisarlo cada viernes'],
  'ingresos-2': ['Usar USD 550 en propuestas nuevas', 'Calcular tu parte en cada venta'],
  'ingresos-3': ['Escribir a David: fecha de pago', 'Cerrar 2 PAF nuevos en el mes', 'Planear 2 más para el mes siguiente'],
  'ingresos-4': ['Ofrecer web a 5 contactos', 'Mandar 2 propuestas de web', 'Vender 2 webs'],
  'ingresos-5': ['Fijar precios de webs', 'Definir qué incluye la web', 'Armar la propuesta de web con precio'],
  'ingresos-6': ['Confirmar el precio en pesos', 'Ponerlo en la propuesta de web'],
  'ingresos-7': ['Definir qué incluye el mantenimiento', 'Ofrecerlo a ex clientes web', '3 mantenimientos'],
  'ingresos-8': ['Escribirlo en la propuesta', 'Avisarlo al cerrar cada venta', 'No crear carpetas sin pago'],

  // Juan · Foco
  'foco-1': ['Elegir el pilar del día cada mañana', 'No abrir otro frente hasta terminar'],
  'foco-2': ['Fijar 2 bloques de venta por semana', 'Ponerlos en el calendario', 'No usarlos para otra cosa'],
  'foco-3': ['Revisión del viernes', 'Mirar el Mandala y la Diana', 'Elegir 3 tareas para la semana'],
  'foco-4': ['Listar lo que te distrae', 'Silenciar avisos en los bloques', 'Anotar ideas nuevas para después'],
  'foco-5': ['Copiar la Diana en papel cada lunes', 'Arrancar el día en papel'],
  'foco-6': ['Fijar la hora de corte', 'Cerrar el día en el CRM a esa hora'],
  'foco-7': ['Fijar 1 día sin trabajo', 'Cortar pantallas antes de dormir'],
  'foco-8': ['Elegir 1 tema por mes', 'Aplicarlo a un cliente o a .CERO'],
};
