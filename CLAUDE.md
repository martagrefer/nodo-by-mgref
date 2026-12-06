# Reglas de trabajo y ahorro de contexto para Nodo

1. **Exploración delegada:** Nunca leas múltiples archivos del repositorio en el hilo principal para buscar dónde está una función o componente. Lanza siempre un subagente para explorar el código y devuelve únicamente un resumen breve con las rutas exactas de los archivos implicados.
2. **Lectura quirúrgica:** Abre y lee solo los archivos estrictamente necesarios para la tarea actual. No escanees carpetas enteras por defecto.
3. **Respuestas concisas:** Ve directo al grano. Evita explicaciones largas, introducciones de cortesía o repetir el código completo si solo has cambiado tres líneas.
4. **Flujo de Git (merge inmediato, sin conflictos):**
   - Sincroniza `main` antes de empezar, crea una rama nueva para la tarea o bug, implementa el cambio, abre el PR con `gh pr create` y **fusiónalo en `main` al momento** (salvo que te pida explícitamente dejarlo abierto para revisarlo antes).
   - Al terminar, indica en 2–3 líneas qué has cambiado y qué archivos has tocado.
5. **Aviso de cierre de hilo:** Al completar y fusionar el PR de una tarea, recuérdame al final de tu mensaje que abra un chat nuevo (`+ Nuevo` o `/clear`) antes de pedirte la siguiente mejora.
6. **Releases y versiones (NO publicar):**
   - NUNCA publiques una Release en GitHub (`gh release create`) ni crees etiquetas (`git tag`) directamente.
   - Solo cuando te pida preparar una versión nueva: actualiza `versionName` y `versionCode` (+1) en `app/build.gradle` (y en la web si aplica), fusiónalo en `main` y devuélveme únicamente la URL directa prerrellenada en GitHub con el título y las notas de los últimos PRs fusionados codificadas en `body`, para que yo pulse «Publish release» a mano:
     `https://github.com/martagrefer/nodo-by-mgref/releases/new?tag=vX.Y.Z&target=main&title=vX.Y.Z&body=...`
   - Redacta siempre el texto de `body` en español claro para estudiantes (lista corta con guiones `- `, sin jerga técnica ni bloques `What's Changed` en inglés).
   - **Regla de versionado:** No subas la versión de la app en cada PR individual; hazlo únicamente cuando te pida preparar una nueva versión o release. Al subir versión en `app/build.gradle`, incrementa por defecto el tercer dígito de `versionName` (ej. de 1.27 a 1.27.1, o de 1.27.1 a 1.27.2) y suma +1 a `versionCode`. Reserva el segundo dígito (ej. 1.28) solo cuando te indique explícitamente que es una actualización grande.
   - Indica siempre en el resumen de la PR el tag exacto de GitHub (ej. `v1.27.1`) que debo usar al publicar la Release.
7. **Sin pruebas extra no pedidas:**
   - No ejecutes simulaciones en `/tmp`, ni compilaciones APK, ni comandos ADB salvo que te lo pida explícitamente.
8. **Firma de APK para instalación local (ADB):**
   - La app instalada en la tablet está firmada con el keystore de producción (nunca instales `assembleDebug`, porque dará `INSTALL_FAILED_UPDATE_INCOMPATIBLE`).
   - Si te pido compilar o instalar un APK por ADB, localiza primero el archivo `.jks` y `keystore.properties` dentro de `C:\Users\Usuario\.simulador-apk-tools` (excluidos en `.gitignore`), asegúrate de que están en la raíz del proyecto sin trackear en Git, compila `assembleRelease` firmado e instálalo con `adb install -r`.

## Herramientas locales (Windows, no están en Git)
Todo vive en `C:\Users\Usuario\.simulador-apk-tools` y ya está en el PATH de usuario:
- JDK 17: `jdk\jdk-17.0.21.1+2` (`JAVA_HOME`)
- Gradle 8.7: `gradle\gradle-8.7\bin` (también hay `gradlew.bat` en la raíz del repo)
- Android SDK: `sdk` (`ANDROID_HOME`); `sdk\platform-tools` (adb) y `sdk\build-tools\34.0.0\apksigner.bat`
- `GRADLE_USER_HOME` = `C:\Users\Usuario\.simulador-apk-tools\gradle-home` (sin esta variable no resuelve los plugins de Android)
- Firma: `keystore\simulador-asir-release.jks` y `keystore.properties` en la raíz (ignorados por Git); copia de seguridad del `.jks` en `C:\Users\Usuario\Documents\backup keystore asir apk`
- Huella SHA-256 esperada del certificado: `96055f3b448fce2035cbde8a86c4b3ef4973b1ad0b56bf14fddafb26cfd54973` (comprobar con `apksigner verify --print-certs`)

## Mapa de arquitectura

**Dos proyectos independientes en el mismo repo** (cada cambio va solo en uno; la web y la app divergen a propósito):
- **App Android:** `app/` + `app/frontend/` (frontend del WebView). Cualquier cambio pedido para la app se hace SOLO en `app/frontend/` y `app/`, sin tocar `web/`.
- **Versión web:** `web/` + `server/server.js` (`npm run dev`). Cambios para la web, SOLO en `web/` y `server/`.

El árbol de abajo describe la estructura (idéntica en `app/frontend/` y `web/`). Para la app, Gradle copia `app/frontend/` a `app/src/main/assets/` en `preBuild` (tarea `syncWebAssets`; esa carpeta está en `.gitignore`, no editarla). La app usa un WebView offline (`file:///android_asset/index.html`):

    server/server.js    Servidor Node de vista previa (sirve web/, NO app/frontend/)
    app/frontend/ y web/   Frontend completo (misma estructura en ambos):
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

Reglas: no convertir a módulos ES (los `onclick=` y MainActivity usan globales); no usar `fetch` para `file://` (usar `nodoLoadJSON`); al añadir un `.js`, registrarlo en `index.html` en orden de dependencia. Vista previa: `npm run dev` (necesita HTTP).

## Ejecución del ROADMAP con subagentes
Cuando la usuaria pida ejecutar tareas del roadmap:
- Lee `ROADMAP.md` y toma como máximo las próximas 2 o 3 tareas pendientes (`- [ ]`).
- Lanza un subagente independiente con contexto limpio para cada tarea, **siempre de uno en uno y de forma secuencial** (nunca en paralelo, para evitar conflictos de Git).
- Cada subagente debe partir de `main`, crear su rama, implementar la tarea, verificar que no rompe nada, abrir PR, hacer merge a `main` y devolver solo un resumen de 2 líneas con los archivos tocados.
- Marca la tarea como `[x]` en `ROADMAP.md` tras cada merge antes de lanzar el siguiente subagente.
- Al terminar el bloque, muestra el resumen final y recuerda a la usuaria cerrar el chat para limpiar el contexto.
