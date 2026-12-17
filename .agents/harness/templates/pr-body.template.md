## Resumen
Integración de cambios desde `developer` hacia `main` validados mediante el Harness SDD.

### Especificaciones / Alcance
- Spec(s): `<spec-id>`

### Tareas del DAG Completadas
- [ ] Backend (`Worker Backend`)
- [ ] Frontend (`Worker Frontend`)
- [ ] QA & Review (`Worker QA`)

### Verificación Obligatoria (Gate)
- [ ] `npm --prefix frontend run lint`
- [ ] `npm --prefix frontend run build`
- [ ] `npm --prefix frontend test`
- [ ] `.\mvnw.cmd test`
- [ ] Revisión contra `docs/constitution.md` y `AGENTS.md`

### Riesgos y Rollback
- Plan de reversión: revertir merge commit en `developer` antes de liberar o cerrar PR.
