# Reglas de trabajo y ahorro de contexto para Nodo

1. **Exploración delegada:** Nunca leas múltiples archivos del repositorio en el hilo principal para buscar dónde está una función o componente. Lanza siempre un subagente para explorar el código y devuelve únicamente un resumen breve con las rutas exactas de los archivos implicados.
2. **Lectura quirúrgica:** Abre y lee solo los archivos estrictamente necesarios para la tarea actual. No escanees carpetas enteras por defecto.
3. **Respuestas concisas:** Ve directo al grano. Evita explicaciones largas, introducciones de cortesía o repetir el código completo si solo has cambiado tres líneas.
4. **Flujo de Git:** Trabaja siempre en una rama nueva por cada tarea o bug. Al terminar, indica qué archivos has tocado, abre el PR y avísame cuando esté listo (o haz merge solo si te lo he pedido explícitamente en el prompt).
5. **Aviso de cierre:** Al completar el PR de una tarea, recuérdame al final de tu mensaje que cierre este chat o ejecute `/clear` antes de pedirte la siguiente mejora.

## Mapa de arquitectura

Fuente única del frontend: `web/` (raíz). `server/server.js` la sirve en desarrollo (`npm run dev`); Gradle la copia a `app/src/main/assets/` en `preBuild` (tarea `syncWebAssets`; esa carpeta está en `.gitignore`, no editarla). La app usa un WebView offline (`file:///android_asset/index.html`):

```
server/server.js    Servidor Node de vista previa (sirve web/)
web/                Frontend completo:
index.html          Solo el HTML + <link>/<script src>. El orden de los scripts importa.
css/styles.css      Todo el CSS (fuentes base64, Tailwind compilado, estilos v12, paletas, v3)
data/
  aso.json redes.json sad.json   Un banco por asignatura (preguntas, chuletas, temas)
  wrong_why.json                 "Por qué no" de cada opción incorrecta
js/  (scripts clásicos, NO módulos ES; comparten ámbito global y se cargan en este orden)
  icons.js          Iconos SVG (en <head>)
  data.js           Carga data/*.json con XHR síncrono (nodoLoadJSON) -> SUBJECTS_DB, WRONG_WHY, EXHIBITS
  storage.js        Claves localStorage, tour, validación de copias, usuarios, appStore, saveState/loadState
  quiz.js           Puntuación (multi/emparejar), checkCurrentAnswer
  stats.js          Exportar fallos .md, evaluación de sesión e historial
  exam.js           Entrega de examen, renderAll, tarjeta de pregunta, updateStatsUI
  cheatsheet.js     Modal de chuletas
  profile.js        Perfil de usuario y copia entre perfiles
  setup.js          Modal de ajustes, paletas, tour interactivo
  patches.js        Parches "V12 integral" (envuelven funciones previas)
  review.js         "Qué repasar" y planificador de examen
  android.js        Puente Android (apkRunAction, importBackupFromText, copias, actualizaciones)
  app.js            Selector de inicio, Object.assign(window,...) e initApp
  notes.js          Mis apuntes (IndexedDB, docx/pdf)  | subject-builder.js  Asignatura desde apuntes
  decks.js          Mazos personalizados (importar banco .json, plantilla, exportar fallos JSON)
  home.js           Vista de inicio                    | subject-editor.js   Editor de asignatura
  glossary.js       Glosario                           | extras.js           UI extra
  subject-pack.js   Importador de paquetes .zip (IndexedDB; puede sustituir aso/redes/sad; alias cyberops_es->sad en data.js) | progress-backup.js  Respaldo de progreso .json (userAccount)
  jszip.min.js      Librería JSZip (va antes de subject-pack.js)
docs/               paquetes-asignatura.md (formato de los paquetes .zip)
pdfjs/              pdf.js (rutas relativas usadas por notes.js)
```

Reglas: no convertir a módulos ES (los `onclick=` y MainActivity usan globales); no usar `fetch` para `file://` (usar `nodoLoadJSON`); al añadir un `.js`, registrarlo en `index.html` en orden de dependencia. Vista previa: `npm run dev` (necesita HTTP).

## Ejecución del ROADMAP con subagentes
Cuando la usuaria pida ejecutar tareas del roadmap:
- Lee `ROADMAP.md` y toma como máximo las próximas 2 o 3 tareas pendientes (`- [ ]`).
- Lanza un subagente independiente con contexto limpio para cada tarea, **siempre de uno en uno y de forma secuencial** (nunca en paralelo, para evitar conflictos de Git).
- Cada subagente debe partir de `main`, crear su rama, implementar la tarea, verificar que no rompe nada, abrir PR, hacer merge a `main` y devolver solo un resumen de 2 líneas con los archivos tocados.
- Marca la tarea como `[x]` en `ROADMAP.md` tras cada merge antes de lanzar el siguiente subagente.
- Al terminar el bloque, muestra el resumen final y recuerda a la usuaria cerrar el chat para limpiar el contexto.
