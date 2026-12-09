-- El admin muestra cuándo termina la oferta de Amazon de cada chollo (en la lista, en la ficha y en la vista
-- previa del post). Ese dato está en las lecturas de la API que guarda el bot: los administradores pueden
-- leerlas; nadie más, y solo el bot las escribe.

grant select on amazon_api_items to authenticated;

create policy amazon_api_items_admin_select on amazon_api_items
    for select to authenticated using (is_admin());

notify pgrst, 'reload schema';
