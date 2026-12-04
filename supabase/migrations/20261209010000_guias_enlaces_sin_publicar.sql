-- Quita de dos guías del 4 de diciembre los enlaces a guías que aún no estaban publicadas (daban 404):
-- «fuentes-de-agua-para-gatos» sale el 10 de diciembre y «lego-para-adultos» el 5 a las 07:00. Se puede ejecutar varias veces.

update guides set intro_md = replace(intro_md, $pb$ Para los gatos, mira también [las fuentes de agua](/guias/fuentes-de-agua-para-gatos).$pb$, '') , updated_at = now() where slug = 'regalos-navidad-perros-gatos-menos-15' and position($pb$ Para los gatos, mira también [las fuentes de agua](/guias/fuentes-de-agua-para-gatos).$pb$ in intro_md) > 0;
update guides set intro_md = replace(intro_md, $pb$ Si buscas otros sets para mayores, mira [LEGO para adultos](/guias/lego-para-adultos).$pb$, '') , updated_at = now() where slug = 'lego-botanicals-para-regalar' and position($pb$ Si buscas otros sets para mayores, mira [LEGO para adultos](/guias/lego-para-adultos).$pb$ in intro_md) > 0;

notify pgrst, 'reload schema';
