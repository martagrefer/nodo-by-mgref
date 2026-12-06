# Nodo

App Android para estudiar cualquier asignatura, de cualquier curso, grado o carrera, con tus propios apuntes: practica tipo test, simulacros con reloj, repaso de fallos, plan diario por temas, chuletas y tus propios apuntes ordenados por temas.

Hecha por Marta Gregoris ([@martagrefer](https://github.com/martagrefer)).

## Asignaturas de prueba
Nodo trae tres asignaturas **de prueba** para que se vea cómo queda una asignatura completa. Cada persona crea después las suyas con sus apuntes.
- **Administración de Sistemas Operativos:** asignatura básica, con banco de preguntas propio redactado a partir de mis apuntes de clase
  (CPD, RAID, Windows Server, Active Directory, LDAP, FSMO, DHCP, GPO, perfiles y DNS).
- **CCNA1:** para preparar la certificación de Cisco. 150 preguntas propias sobre OSI, Ethernet, IPv4/IPv6, subnetting, ICMP,
  transporte, aplicación y configuración básica de routers y switches, con chuletas.
- **CyberOps Associate:** para preparar la certificación de Cisco. 150 preguntas propias (enunciados en inglés, pistas en español) en 28 módulos, con chuletas.

> **Derechos de autor:** no importes en Nodo material de Cisco con derechos de autor (temarios, presentaciones, exámenes o preguntas oficiales).
> Usa solo tus propios apuntes.

## Funciones
- Modo práctica con corrección al momento y explicación de por qué cada opción incorrecta no es la buena.
- Simulacros con reloj y nota final, repaso de fallos y porcentaje de acierto por tema.
- Plan de repaso diario y recordatorio (por defecto a las 17:00, configurable en Ajustes de la app).
- **Mis apuntes:** añade tus apuntes en Word (.docx) o PDF (beta: solo con texto seleccionable, sin OCR) y se ordenan solos por tema o módulo (por el nombre del archivo,
  por títulos como «Tema 3» / «Módulo 5», por las pestañas de Google Docs o por su contenido). Se leen sin conexión, con índice,
  y desde la pista de cada pregunta puedes abrir los apuntes de su tema. Se guardan solo en el dispositivo.
  Cada apunte nuevo amplía las chuletas y el glosario (y, en tus asignaturas propias, también las preguntas).
- **Glosario** de términos y siglas por asignatura, con buscador, y exportación/importación en `.md`.
- **Planificación del examen:** fecha, cuenta atrás, temas estudiados (se marcan solos cuando aciertas todas sus preguntas al menos 2 veces) y reparto por semanas.
- Aspecto «cuaderno de estudio» (Literata + Inter, iconos de línea), 10 paletas de colores en modo claro («papel») y oscuro, y desplegables con el diseño de la app.
- **Ajustes de la asignatura** en todas las asignaturas: nombre e icono, editar preguntas y respuestas, y ampliar glosario y preguntas a partir del temario
  (en las asignaturas de prueba los cambios se guardan en el dispositivo como una capa encima del banco original y se pueden deshacer).
- Perfiles independientes: cada persona crea el suyo y lleva su propio progreso.
- Copia automática al salir de la app (`Descargas/NodoByMGref/Copias automaticas`) y exportación/importación en `.json`.
- Copia interna de la «última copia buena» del progreso en el almacenamiento privado de la app: si el guardado principal se daña, se recupera sola.
- Accesos directos del icono: Plan de hoy, Mis fallos y Simulacro 50.
- Actualizaciones desde la propia app (lee la última Release de este repositorio).
- **Nueva asignatura desde tus apuntes:** sube uno o varios `.docx` o `.pdf` y Nodo crea la asignatura con sus módulos
  (según los títulos del documento), los apuntes de cada módulo, chuletas y preguntas generadas sin conexión
  (definiciones, siglas, listas «¿Cuál NO…?», ventajas e inconvenientes, datos con números, emparejar y selección múltiple).
  Todo se queda en el dispositivo y se puede eliminar desde Inicio. Con «Ver un ejemplo» se ve cómo se crea una asignatura con unos apuntes de muestra, sin guardar nada.
  Se puede editar (nombre, icono, módulos y cada pregunta) y marcar preguntas «🔧 Para editar» mientras estudias.
- **Preguntas con tu IA** (Ajustes de la asignatura): Nodo prepara las instrucciones para la IA que uses (asignatura, módulos, formato JSON y,
  si quieres, tus apuntes); pegas su respuesta o el archivo y Nodo revisa las preguntas antes de añadirlas. Nodo no se conecta a ninguna IA.
- La lectura de PDF usa [pdf.js](https://github.com/mozilla/pdf.js) (Apache-2.0, licencia en `web/pdfjs/LICENSE.txt`).

## Descargar
En [Releases](../../releases/latest) está la última APK (`NodoByMGref-vX.Y.apk`). Para instalarla hay que permitir
«Instalar apps desconocidas» en Android.

## Compilar
- Release firmada: `gradle assembleRelease` con JDK 17 y Android SDK 34 (requiere `keystore.properties`, que no está en el repositorio).
- **GitHub Actions** (`.github/workflows/build-apk.yml`) compila la APK firmada con la clave guardada en los *secrets*
  del repositorio (`KEYSTORE_BASE64`, `KEYSTORE_PASSWORD`, `KEY_ALIAS`, `KEY_PASSWORD`) y comprueba la firma antes de publicar.
  - Cada push a `main` genera una APK de prueba en *Actions → ejecución → Artifacts*.
  - Para publicar: sube `versionName` y `versionCode` (+1) en `app/build.gradle` y crea la Release `vX.Y`.
    Si la etiqueta no coincide con `versionName`, no se publica.
- Vista previa web: `npm run dev` (`server/server.js`, puerto 3000, sirve `web/`, la versión web; la app usa `app/frontend/`). Ya no basta con abrir `index.html` por `file://` en el navegador: los bancos `data/*.json` se cargan por XHR (en la app Android funciona; en escritorio usa un servidor HTTP).

## Para asistentes de IA que editen este repositorio
- El simulador está dividido en `app/frontend/` (app) y `web/` (web), con la misma estructura (`index.html`, `css/`, `js/`, `data/`). Ver «Mapa de arquitectura» en `CLAUDE.md`.
- **No tocar** la firma de `app/build.gradle`, ni crear keystores, ni subir APKs, ni modificar el flujo de GitHub Actions.
- Parte siempre de la última versión de `main`. Nunca sustituyas `.github/workflows/`, `README.md` ni `app/build.gradle`
  por copias antiguas, y no añadas `gradlew` ni `gradle/wrapper/` (GitHub usa Gradle 8.7).
- **No añadir preguntas copiadas de exámenes o cursos de terceros** (por ejemplo, Cisco NetAcad): solo contenido propio.

## Licencia
© 2026 Marta Gregoris. **Todos los derechos reservados.** Puedes instalar la APK oficial para estudiar y leer el código,
pero no copiarlo, modificarlo ni redistribuirlo sin permiso. Detalles en [LICENSE](LICENSE).

## Aviso
Proyecto personal de estudio, sin relación con ningún centro educativo ni fabricante. Los nombres de productos y
tecnologías que aparecen en las chuletas pertenecen a sus respectivos propietarios.

El repo contiene dos proyectos independientes: la **app Android** (`app/` + `app/frontend/`) y la **versión web** (`web/` + `server/server.js`). Los cambios de la app van solo en `app/frontend/` y `app/`; los de la web, solo en `web/`.

El frontend de la app vive en `app/frontend/`. Gradle lo copia a `app/src/main/assets/` (ignorado por Git) en cada compilación mediante `syncWebAssets` (enganchada a `preBuild`).
