# Nodo

**App Android para estudiar con tus propios apuntes.** Practica tipo test, simulacros con reloj, repaso de fallos, plan diario hasta el examen, chuletas y glosario, todo sin conexión (salvo la comprobación automática de versiones y la descarga voluntaria de la APK) y con tu contenido personal guardado localmente.

Proyecto personal de [@martagrefer](https://github.com/martagrefer) · Android (Java + WebView) con arquitectura offline-first.

<p align="center">
  <img src="claro-1-inicio.png" alt="Pantalla de inicio en modo claro" width="23%" />
  <img src="claro-2-practica.png" alt="Modo práctica en modo claro" width="23%" />
  <img src="claro-3-plan.png" alt="Planificación semanal en modo claro" width="23%" />
  <img src="claro-4-estadisticas.png" alt="Desglose por tema en modo claro" width="23%" />
</p>

<p align="center">
  <img src="oscuro-1-inicio.png" alt="Pantalla de inicio en modo oscuro" width="23%" />
  <img src="oscuro-2-practica.png" alt="Modo práctica en modo oscuro" width="23%" />
  <img src="oscuro-3-plan.png" alt="Planificación semanal en modo oscuro" width="23%" />
  <img src="oscuro-4-estadisticas.png" alt="Desglose por tema en modo oscuro" width="23%" />
</p>
</p>
<p align="center"><sub>Modo claro y oscuro. Los datos de las capturas son de ejemplo.</sub></p>

## Instalar la app
Nodo es una **aplicación Android** que funciona **sin conexión** para estudiar; el contenido personal se almacena localmente en el dispositivo (Android puede incluir datos de la aplicación en sus copias de seguridad, según la configuración del dispositivo). Solo se conecta a GitHub para avisarte de versiones nuevas y para descargar la APK si tú lo pides.

1. Abre la [última Release](../../releases/latest) desde el móvil o la tablet y descarga el archivo `NodoByMGref-vX.Y.Z.apk`.
2. Al abrirlo, Android te pedirá permitir «Instalar apps desconocidas» para tu navegador o gestor de archivos. Acéptalo solo para este paso.
3. Instala y abre **Nodo**.

Requiere **Android 8.0 o superior**.

## Actualizar
- La propia app consulta automáticamente a GitHub si hay una versión nueva (al abrirla, como mucho cada 6 horas, y una vez al día en segundo plano) y te avisa. La APK **no se descarga sola**: solo si pulsas «Descargar», el gestor de descargas de Android la descarga desde GitHub (una conexión de red voluntaria) y después abres el instalador.
- También puedes descargar la nueva APK de la última Release e instalarla a mano.
- **Instala siempre la nueva versión encima de la aplicación que ya tienes, sin desinstalarla.** Android actualiza una app así cuando la APK tiene el mismo identificador (`com.mgref.nodo`), la misma firma y un número de versión mayor.
- Esa es la vía de actualización prevista, pero este documento no garantiza de forma absoluta que tu progreso se conserve en todos los casos. Por prudencia, exporta una copia `.json` desde la app antes de actualizar y guárdala fuera de la app.
- Si algo falla al actualizar, no borres los datos de la app ni la desinstales: abre un [issue](../../issues) describiendo el mensaje que ves.

### Comprobar la firma (opcional)
Todas las APK oficiales están firmadas con el mismo certificado. Con `apksigner verify --print-certs NodoByMGref-vX.Y.Z.apk` la huella SHA-256 debe ser:

```
96055f3b448fce2035cbde8a86c4b3ef4973b1ad0b56bf14fddafb26cfd54973
```

Si no coincide, no la instales: no es una versión oficial.

## Asignaturas de ejemplo
Nodo trae dos asignaturas **de ejemplo** para que se vea cómo queda una asignatura completa. Cada persona crea después las suyas con sus apuntes.
- **Administración de Sistemas Operativos:** asignatura básica, con banco de preguntas propio redactado a partir de mis apuntes de clase
  (CPD, RAID, Windows Server, Active Directory, LDAP, FSMO, DHCP, GPO, perfiles y DNS).
- **Seguridad y Operaciones SOC:** 150 preguntas originales en español, con chuletas, sobre operaciones de seguridad.

> **Derechos de autor:** usa solo tus propios apuntes o material que tengas derecho a usar. No importes en Nodo contenido de terceros protegido por derechos de autor (libros, cursos, certificaciones, exámenes y preguntas oficiales, material de empresas o centros).

## Funciones
- Modo práctica con corrección al momento y explicación de por qué cada opción incorrecta no es la buena.
- Simulacros con reloj y nota final, repaso de fallos y porcentaje de acierto por tema.
- Plan de repaso diario y recordatorio (por defecto a las 17:00, configurable en Ajustes de la app).
- **Mis apuntes:** añade tus apuntes en Word (.docx) o PDF (beta: solo con texto seleccionable, sin OCR) y se ordenan solos por tema o módulo. Se leen sin conexión, con índice,
  y desde la pista de cada pregunta puedes abrir los apuntes de su tema. El contenido personal se almacena localmente en el dispositivo (Android puede incluir datos de la aplicación en sus copias de seguridad, según la configuración del dispositivo).
- **Glosario** de términos y siglas por asignatura, con buscador, y exportación/importación en `.md`.
- **Planificación del examen:** fecha, cuenta atrás, temas estudiados y reparto por semanas.
- Aspecto «cuaderno de estudio», 10 paletas de colores en modo claro y oscuro.
- **Ajustes de la asignatura:** nombre e icono, editar preguntas y respuestas, y ampliar glosario y preguntas a partir del temario.
- Perfiles independientes: cada persona crea el suyo y lleva su propio progreso.
- Copia automática al salir de la app (`Descargas/NodoByMGref/Copias automaticas`) y exportación/importación en `.json`, más una copia interna de la «última copia buena» del progreso.
- Accesos directos del icono: Plan de hoy, Mis fallos y Simulacro 50.
- Avisos de versión nueva desde la propia app (consulta la última Release de este repositorio) y descarga de la APK solo cuando tú pulsas «Descargar».
- **Nueva asignatura desde tus apuntes:** sube uno o varios `.docx` o `.pdf` y Nodo crea la asignatura con sus módulos, los apuntes de cada módulo, chuletas y preguntas generadas sin conexión.
- **Preguntas con tu IA:** Nodo prepara las instrucciones para la IA que uses; pegas su respuesta y Nodo revisa las preguntas antes de añadirlas. Nodo no se conecta a ninguna IA.

## Privacidad
El contenido personal se almacena localmente en el dispositivo y Nodo no lo transmite a servidores propios ni de terceros. Android puede incluir datos de la aplicación en sus copias de seguridad, según la configuración del dispositivo. No hay cuentas, ni anuncios, ni analítica.
La app solo se conecta a GitHub: una **consulta automática y periódica** a la última Release para saber si hay una versión nueva, y la **descarga voluntaria de la APK** cuando pulsas «Descargar». En ambos casos se transmiten datos técnicos de conexión, como la dirección IP y la cabecera correspondiente: en la consulta de versiones se envía `User-Agent: NodoByMGref-Android`, mientras que en la descarga voluntaria mediante `DownloadManager` se envía el `User-Agent` estándar utilizado por Android.
La app no se conecta a ninguna IA: «Preguntas con tu IA» solo prepara un texto para que lo copies tú.
Detalle de datos y permisos en [PRIVACY.md](PRIVACY.md).

## Código fuente no publicado · Todos los derechos reservados
**El código fuente de Nodo no está publicado.** Este repositorio contiene solo la presentación del proyecto y los avisos legales; la app se distribuye compilada en [Releases](../../releases).

© 2026 Marta Gregoris. **Todos los derechos reservados.** Descargar la APK te permite **usar** la aplicación para estudiar, pero **no concede derechos** para copiarla, modificarla, descompilarla, redistribuirla ni crear obras derivadas sin autorización expresa y por escrito de la autora. Detalles en [LICENSE](LICENSE).

Para pedir permisos o hacer consultas, abre un [issue](../../issues).

## Créditos
Nodo incluye software y tipografías de terceros (pdf.js, core-js, JSZip, pako, Tailwind CSS, Inter, Literata y JetBrains Mono) con sus propias licencias. Detalle en [THIRD-PARTY.md](THIRD-PARTY.md).

## Aviso
Proyecto personal de estudio, sin relación con ningún centro educativo ni fabricante. Los nombres de productos y
tecnologías que aparecen en las chuletas pertenecen a sus respectivos propietarios.
