# Paquetes de asignatura (.zip)

Ajustes → **📚 Mazos personalizados → Importar paquete (.zip)**. Se lee con JSZip local
(`web/js/jszip.min.js`, MIT), sin conexión, y todo se guarda en IndexedDB
(`nodo_paquetes_v1`) bajo el `subjectId` del paquete. Código: `web/js/subject-pack.js`.

> No empaquetes material con derechos de autor (temarios, exámenes o preguntas oficiales).

## Estructura

```
mi_paquete.zip
├── manifest.json
├── questions.json        (nombre libre, indicado en el manifest)
├── cheatsheet.json       (opcional)
├── topics.json           (opcional)
├── exhibits/             imágenes .png .jpg .jpeg .gif .webp .svg
└── notes/                apuntes .md o .txt (01-intro.md → módulo 1)
```

Puede ir todo dentro de una carpeta raíz: se localiza por `manifest.json`.

## manifest.json

```json
{
  "format": "nodo-pack",
  "formatVersion": 1,
  "subjectId": "mi_asignatura",
  "name": "Mi asignatura",
  "fullName": "Mi asignatura (nombre largo)",
  "icon": "📘",
  "version": "1.0.0",
  "questions": "questions.json",
  "cheatSheet": "cheatsheet.json",
  "topics": "topics.json"
}
```

| Campo | Obligatorio | Notas |
|---|---|---|
| `subjectId` | sí | 2-40 caracteres `[a-z0-9_-]`. Los ids integrados (`aso`, `redes`, `sad`; `cyberops_es` y `cyberops` son alias de `sad`) están protegidos: el paquete se importa con su propio id (`aso_privado`, `redes_privado`, `cyberops_privado`) y no pisa las asignaturas de prueba. El progreso de un respaldo .json con claves antiguas (`aso`, `cyberops_es`, `redes`) se vincula al paquete `*_privado` si está importado. No puede coincidir con mazos/asignaturas propias que no vengan de un paquete. Reimportar el mismo `subjectId` sustituye el paquete. |
| `name` | sí | Nombre corto. |
| `version` | no | Si cambia, los apuntes se vuelven a copiar a «Mis apuntes». |
| `questions` | sí | Ruta a un JSON: lista de preguntas **o** un objeto como `web/data/*.json` (`questions`, `moduleNames`, `cheatSheet`, `cheatSheetCategories`). |
| `cheatSheet` | no | Lista de `{cat, term, mod, desc}` u objeto `{cheatSheet, cheatSheetCategories}`. |
| `topics` / `moduleNames` | no | `{"1": "Tema 1: …", "2": …}` (o `{moduleNames: {...}}`). Si falta, se deduce del módulo más alto. |

## Preguntas

Mismo formato que la plantilla de mazos (`single`, `multi`, `match`; ver «Plantilla .json»).
Para una imagen, añade `"exhibit": "exhibits/topologia.png"` (o solo `"topologia.png"`).
Las imágenes se guardan como blobs en IndexedDB y se muestran con URLs `blob:` creadas al arrancar.

## Apuntes (notes/)

`.md` (títulos `#`, listas `-`, `**negrita**`, `` `código` ``, bloques ```` ``` ````, imágenes
`![alt](exhibits/x.png)` de hasta 1 MB) o `.txt`. El número inicial del nombre fija el módulo.
Se copian a «Mis apuntes» de cada usuario la primera vez que abre esa asignatura.

## Límites

Zip ≤ 60 MB; cada archivo ≤ 10 MB. Las preguntas también se copian en `localStorage`
para registrarse de forma síncrona al arrancar; si no cabe, se restauran desde IndexedDB
(en ese caso el progreso guardado antes de que cargue podría no conservarse).

## IDs, «por qué no», tablas y SVG

- **`id` de pregunta**: si cada pregunta trae `id` (entero > 0, único) se conserva tal cual (las estadísticas se enlazan por id); las que no lo traen reciben max+1.
- **`whyNot`** (por pregunta): objeto `{"0":"por qué no la 0","2":"…"}` (en emparejar `"c0"`, `"c1"`…) o array por opción. Alternativa: `manifest.wrongWhy` → JSON con el formato de `data/wrong_why.json` (`{"idPregunta":{"opción":"texto"}}`).
- **Apuntes `.md`**: admiten tablas (`| a | b |` + fila `|---|---|`, alineación con `:`).
- **SVG**: se muestran sobre tarjeta blanca (legibles en modo claro y oscuro).

## Inglés opcional, glosario y nombres

- **Inglés (botón ES/EN junto a «Pista»)**: cada pregunta puede añadir `q_en`, `opts_en` (misma longitud que `opts`), `exp_en`, `hint_en`; en `match`, `prompt_en`/`ans_en` en cada pareja (y `choices_en` alineado con `choices` para las opciones extra). Solo las preguntas con inglés muestran el botón (atajo `L`).
- **Glosario**: `glossary.json` en la raíz del zip (o ruta en `manifest.glossary`): lista de `{term, exp, definition|def, block, parent}`. Sustituye el glosario integrado de la asignatura (se guarda en IndexedDB con el paquete).
- **Inglés en archivo aparte (opcional)**: `questionsEn` en el manifest (o `questions_en.json` en la raíz): lista con el mismo `id` que cada pregunta y `q_en`/`opts_en`/`exp_en`/`hint_en` (o `q`/`opts`/`exp`/`hint`). Activa el botón ES/EN junto a «Pista».
