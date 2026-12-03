# Nodo by MGref

App Android de estudio para ASIR: practica tipo test, simulacros con reloj, repaso de fallos, plan diario por temas, chuletas y tus propios apuntes ordenados por temas.

Hecha por Marta Gregoris ([@martagrefer](https://github.com/martagrefer)).

## Asignaturas
- **ASO (Administración de Sistemas Operativos):** banco de preguntas propio, redactado a partir de mis apuntes de clase
  (CPD, RAID, Windows Server, Active Directory, LDAP, FSMO, DHCP, GPO, perfiles y DNS).
- **Seguridad y Alta Disponibilidad (2º):** 150 preguntas propias (enunciados en inglés, pistas en español) en 28 módulos, con chuletas.
- **Introducción a las Redes (1º):** 150 preguntas propias sobre OSI, Ethernet, IPv4/IPv6, subnetting, ICMP, transporte,
  aplicación y configuración básica de routers y switches, con chuletas.

## Funciones
- Modo práctica con corrección al momento y explicación de por qué cada opción incorrecta no es la buena.
- Simulacros con reloj y nota final, repaso de fallos y porcentaje de acierto por tema.
- Plan de repaso diario y recordatorio (por defecto a las 17:00, configurable en Ajustes de la app).
- **Mis apuntes:** añade tus apuntes en Word (.docx) o PDF (beta: solo con texto seleccionable, sin OCR) y se ordenan solos por tema o módulo (por el nombre del archivo,
  por títulos como «Tema 3» / «Módulo 5», por las pestañas de Google Docs o por su contenido). Se leen sin conexión, con índice,
  y desde la pista de cada pregunta puedes abrir los apuntes de su tema. Se guardan solo en el dispositivo.
  Cada apunte nuevo amplía las chuletas y el glosario (y, en tus asignaturas propias, también las preguntas).
- **Glosario** de términos y siglas por asignatura, con buscador, y exportación/importación en `.md`.
- **Planificación del examen:** fecha, cuenta atrás, temas estudiados (se marcan solos al llegar al 75 %) y reparto por semanas.
- 10 paletas de colores, en modo claro y oscuro, y desplegables con el diseño de la app.
- Perfiles independientes: cada persona crea el suyo y lleva su propio progreso.
- Copia automática al salir de la app (`Descargas/NodoByMGref/Copias automaticas`) y exportación/importación en `.json`.
- Accesos directos del icono: Plan de hoy, Mis fallos y Simulacro 50.
- Actualizaciones desde la propia app (lee la última Release de este repositorio).
- **Nueva asignatura desde tus apuntes:** sube uno o varios `.docx` o `.pdf` y Nodo crea la asignatura con sus módulos
  (según los títulos del documento), los apuntes de cada módulo, chuletas y preguntas generadas sin conexión
  (definiciones, siglas, emparejar y selección múltiple). Todo se queda en el dispositivo y se puede eliminar desde Inicio.
  Se puede editar (nombre, icono, módulos y cada pregunta) y marcar preguntas «🔧 Para editar» mientras estudias.
- La lectura de PDF usa [pdf.js](https://github.com/mozilla/pdf.js) (Apache-2.0, licencia en `app/src/main/assets/pdfjs/LICENSE.txt`).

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
- Vista previa web: `npm run dev` (`server.js`, puerto 3000), o abrir `app/src/main/assets/index.html` en el navegador.

## Para asistentes de IA que editen este repositorio
- El simulador es un único HTML: `app/src/main/assets/index.html`.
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
