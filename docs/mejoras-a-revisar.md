# Mejoras a revisar

Ideas para probar más adelante. No llevan casilla `[ ]` a propósito: el ROADMAP automático no las ejecuta solas.

## Temas, opción C: renumerar y reordenar con etiqueta propia

Cada tema tendría un número de visualización editable («T3», «T2.1») separado del identificador interno, para reordenar y renumerar sin romper `q.module`, `doc.module`, `planner.studied`, el historial ni las copias `.json` antiguas.

- Hay que migrar asignaturas y copias.
- Decidir también si se pueden quitar temas con preguntas (dejándolas «sin tema», con aviso y opción de asignarles tema).
- Base ya hecha en el PR 68 (`web/js/topics.js`, capa `subjProfile.topics`). Para la app, el equivalente va en `app/frontend/`.
