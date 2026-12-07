# Privacidad de Nodo

Última revisión: 7 de diciembre de 2026. Describe el comportamiento de la versión v1.27.7.

## Resumen
- Nodo **no tiene cuentas, ni anuncios, ni analítica**, y **no transmite el contenido personal que creas** (perfiles, progreso, estadísticas, notas, apuntes, asignaturas, preguntas y ajustes) a ningún servidor propio ni de terceros.
- El contenido personal se almacena localmente en el dispositivo y Nodo no lo transmite a servidores propios ni de terceros. Android puede incluir datos de la aplicación en sus copias de seguridad, según la configuración del dispositivo.
- La app solo se conecta a GitHub, y de dos formas distintas: una **consulta automática y periódica** a la última Release para saber si hay versión nueva, y la **descarga voluntaria de la APK** cuando tú pulsas «Descargar». En la consulta de versión, GitHub recibe tu dirección IP y la cabecera `User-Agent: NodoByMGref-Android`. Durante la descarga voluntaria, GitHub y los servidores de descarga a los que pueda redirigir reciben los datos técnicos habituales de esa conexión, como la dirección IP y el `User-Agent` utilizado por Android; en ningún caso recibe contenido personal tuyo.

## Qué se guarda y dónde
- **En el dispositivo:** el progreso, las estadísticas, las notas, los apuntes (`.docx`/`.pdf` que importes), las asignaturas que crees y los ajustes. Se almacena en el espacio privado de la app (WebView, `localStorage` e IndexedDB).
- **Copias de seguridad:** la app guarda copias `.json` en `Descargas/NodoByMGref/Copias automaticas` y puedes exportar e importar tu progreso a mano. Esos archivos son tuyos: Nodo no los sube a ninguna parte. Si los compartes, decides tú con quién.
- **Sin cifrar:** las copias y exportaciones `.json` se guardan **sin cifrar**, en texto legible, en la carpeta `Descargas`, que es almacenamiento compartido del dispositivo: otras apps con acceso a ese almacenamiento o a los archivos podrían leerlas. Guárdalas y compártelas con cuidado, y bórralas si ya no las necesitas.
- **Archivo de actualización:** cuando descargas una versión nueva, el `.apk` queda en `Descargas/NodoByMGref`. Nodo no lo borra después de instalar; puedes eliminarlo tú.
- **Copia de Android:** la app permite la copia de seguridad del sistema (`allowBackup`) y no define reglas que excluyan datos: el sistema puede incluir todos los datos de la app si tienes activada la copia de Android o de Google en tu móvil, según tu configuración.

## Conexiones de red
En la versión v1.27.7, Nodo se comunica únicamente con GitHub, de dos formas distintas:

**1. Consulta de versión (automática y periódica).**
- Es un `GET` a `https://api.github.com/repos/martagrefer/nodo-by-mgref/releases/latest`.
- Se hace al abrir la app (como mucho cada 6 horas) y en una comprobación diaria en segundo plano.
- Sirve para saber si hay una versión más nueva. La petición no incluye tu contenido personal; en la consulta de versión, GitHub recibe tu dirección IP y la cabecera `User-Agent: NodoByMGref-Android`.

**2. Descarga de la APK (voluntaria).**
- Solo ocurre si hay una versión nueva y **tú pulsas «Descargar»**; la app nunca descarga la APK por su cuenta.
- La descarga la realiza el gestor de descargas de Android (`DownloadManager`) desde la dirección que indica esa Release. Durante la descarga voluntaria, GitHub y los servidores de descarga a los que pueda redirigir reciben los datos técnicos habituales de esa conexión, como la dirección IP y el `User-Agent` utilizado por Android.
- Esa petición tampoco incluye tu contenido personal.
- Si prefieres descargar la APK a mano desde tu navegador, esa conexión es la de tu navegador, no la de Nodo.

GitHub trata esos datos técnicos según su propia política de privacidad. Nodo no los recibe ni los almacena.

La app declara en su configuración Android `usesCleartextTraffic="true"`, que permite en general conexiones HTTP sin cifrar. Sin embargo, el código de Nodo no usa ninguna dirección `http://`: la consulta de versión va por HTTPS y la descarga voluntaria parte de la URL HTTPS de GitHub Releases (sin que Nodo pueda garantizar el comportamiento posterior de los servidores de descarga a los que pueda redirigir `DownloadManager`). Es un ajuste más permisivo de lo necesario, pendiente de revisar; no se ha cambiado en esta versión.

Las tipografías (incluida JetBrains Mono) y la lectura de PDF (pdf.js) van **incluidas en la app**: no se descargan de ningún servidor. Los componentes de terceros y sus licencias están en [THIRD-PARTY.md](THIRD-PARTY.md).

La función «Preguntas con tu IA» **no se conecta a ninguna IA**: solo prepara un texto que tú copias y pegas donde quieras.

## Permisos de Android
| Permiso | Para qué se usa |
|---|---|
| `INTERNET` | Solo para consultar si hay versión nueva y, si tú lo pides, descargar la APK desde GitHub. |
| `REQUEST_INSTALL_PACKAGES` | Para abrir el instalador de Android y actualizar la propia app. |
| `POST_NOTIFICATIONS` | Notificaciones locales: el recordatorio de estudio y el aviso de versión nueva. |
| `RECEIVE_BOOT_COMPLETED` | Para reprogramar esos recordatorios cuando reinicias el móvil. |
| `VIBRATE` | Vibración al responder, si la tienes activada. |

## Contacto
Dudas o peticiones: abre un issue en este repositorio.
