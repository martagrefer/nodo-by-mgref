# Reglas de trabajo y ahorro de contexto para Nodo

1. **Exploración delegada:** Nunca leas múltiples archivos del repositorio en el hilo principal para buscar dónde está una función o componente. Lanza siempre un subagente para explorar el código y devuelve únicamente un resumen breve con las rutas exactas de los archivos implicados.
2. **Lectura quirúrgica:** Abre y lee solo los archivos estrictamente necesarios para la tarea actual. No escanees carpetas enteras por defecto.
3. **Respuestas concisas:** Ve directo al grano. Evita explicaciones largas, introducciones de cortesía o repetir el código completo si solo has cambiado tres líneas.
4. **Flujo de Git:** Trabaja siempre en una rama nueva por cada tarea o bug. Al terminar, indica qué archivos has tocado, abre el PR y avísame cuando esté listo (o haz merge solo si te lo he pedido explícitamente en el prompt).
5. **Aviso de cierre:** Al completar el PR de una tarea, recuérdame al final de tu mensaje que cierre este chat o ejecute `/clear` antes de pedirte la siguiente mejora.
