| **Generar y emitir histogramas de cobros** |
| - |
| Como locador, quiero generar y emitir reportes e histogramas de mis cobros, para visualizar la evolución mensual de mis ingresos, el estado de los pagos de mis propiedades y exportar la información filtrada. |
| **Criterios de aceptación:** |
| - Se debe haber iniciado sesión con un usuario que posea el rol de locador. |
| - Se debe acceder desde la opción "Reportes" del panel de locador. |
| - Si el locador no posee propiedades o cobros registrados en el período seleccionado, se debe informar mediante un mensaje amigable indicando que no hay datos para mostrar. |
| - Se debe poder filtrar el reporte por propiedad (mostrando "Todas las propiedades" por defecto o permitiendo seleccionar una propiedad específica del locador). |
| - Se debe poder filtrar el período mediante rangos predefinidos ("Últimos 12 meses" por defecto, "Últimos 6", "Año 2026" / año en curso) o mediante un rango personalizado de mes/año "Desde / hasta". |
| - Se deben mostrar cuatro tarjetas de resumen para el período filtrado: "Cobrado en el período" (monto total cobrado y variación porcentual respecto al período equivalente anterior), "No cobrado" (monto total correspondiente a períodos pendientes o vencidos), "Promedio mensual" cobrado y "Cobrabilidad" (porcentaje de cobros efectuados sobre el total del período). |
| - Se debe mostrar un histograma de barras apiladas ("Cobros por mes") en pesos corrientes imputados al período correspondiente (no a la fecha de pago), diferenciando visualmente los montos en estado "Cobrado", "Pendiente" y "Vencido", acompañado del total cobrado del período. |
| - Se debe mostrar una tabla de detalle mensual ("Mes") con los montos cobrados, pendientes o vencidos y el estado consolidado del período ("Pagado", "Pendiente", "Vencido"). |
| - Se debe mostrar un desglose "Por propiedad" listando cada propiedad incluida en el filtro, su monto total cobrado en el período, una barra de progreso proporcional y la cantidad de períodos cobrados sobre el total del período (indicando si existen períodos vencidos o anulados/recargados). |
| - Se debe mostrar, por mes, el ingreso total esperado entre todas las propiedades del locador vs lo ya cobrado. |
| - Se debe permitir emitir y descargar el reporte en formato CSV mediante la opción "Exportar a CSV". |
| - Se debe permitir emitir y descargar el reporte en formato PDF (incluyendo el histograma, las métricas y el detalle) mediante la opción "Exportar a PDF". |
| **Pruebas de usuario:** |
| - Probar acceder a al panel de reportes sin haber iniciado sesión (falla). |
| - Probar acceder al panel de reportes con un usuario que solo posee rol de locatario y no es locador (falla). |
| - Probar consultar los reportes de cobros como locador y verificar que por defecto se muestren los últimos 12 meses para todas sus propiedades junto con las tarjetas de totales, el histograma mensual, la tabla de detalle y el desglose por propiedad (pasa). |
| - Probar filtrar el reporte seleccionando una propiedad específica y verificar que las tarjetas, el histograma y las tablas se actualicen reflejando únicamente dicha propiedad (pasa). |
| - Probar filtrar el reporte utilizando los rangos predefinidos ("Últimos 12 meses", "Últimos 6", año en curso) y un rango personalizado "Desde / hasta" (pasa). |
| - Probar ingresar un rango de fechas personalizado donde la fecha "Desde" sea posterior a la fecha "Hasta" (falla). |
| - Probar verificar que el histograma "Cobros por mes" diferencie visualmente los períodos cobrados, pendientes y vencidos e impute los montos al mes del período correspondiente y no a la fecha de pago (pasa). |
| - Probar consultar el reporte en un período sin cobros registrados y verificar que se muestre un mensaje informativo amigable (pasa). |
| - Probar presionar el botón "Exportar a CSV" con filtros aplicados y verificar que se descargue un archivo CSV válido que contenga exactamente los datos filtrados visibles en pantalla (pasa). |
| - Probar presionar el botón "Exportar a PDF" con filtros aplicados y verificar que se descargue un archivo PDF válido con el histograma y los datos filtrados visibles en pantalla (pasa). |
