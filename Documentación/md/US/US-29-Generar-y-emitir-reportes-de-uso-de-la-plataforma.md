| **Generar y emitir reportes de uso de la plataforma** |
| - |
| Como administrador de la plataforma, quiero generar y emitir reportes de uso del sistema, para monitorear la actividad general, evaluar los indicadores de beneficios esperados y respaldar la toma de decisiones sin comprometer la privacidad ni los datos financieros de los usuarios. |
| **Criterios de aceptación:** |
| - Se debe haber iniciado sesión con un usuario que posea el rol de Administrador. |
| - Se debe mostrar una sección de totales históricos de la plataforma con los siguientes indicadores: cantidad de usuarios registrados, cantidad de propiedades publicadas, cantidad de contratos vigentes y cantidad de pagos procesados en el mes en curso. |
| - Se debe mostrar una sección correspondiente al período de los últimos 6 meses con las métricas de: altas de usuarios, propiedades publicadas en el período y contratos firmados, indicando para cada una la variación porcentual respecto al mes anterior. |
| - Se debe mostrar un gráfico de barras agrupadas ("Actividad mes a mes") correspondiente a los últimos 6 meses con tres series diferenciadas: Altas, Publicaciones y Contratos firmados. |
| - Si el mes más reciente del gráfico se encuentra en curso, sus barras deben dibujarse normalmente pero se debe mostrar una aclaración explícita al pie indicando que es un mes incompleto y los días transcurridos sobre el total del mes (por ejemplo: *"mes incompleto, 17 de 30 días"*), sin proyectar valores sin aclararlo. |
| - Se debe mostrar la sección "Indicadores de los beneficios esperados" con las métricas: tiempo promedio en días entre la postulación aceptada y la firma completa, y porcentaje de contratos suscriptos con al menos una firma remota. |
| - Se debe mostrar la sección "Embudo del período" con el desglose secuencial de: visitantes que buscaron, usuarios que se registraron, usuarios que enviaron una solicitud, solicitudes aceptadas, contratos firmados y contratos con garante. |
| - Se debe permitir emitir y descargar el reporte de uso en formato CSV mediante el botón "Exportar a CSV". |
| - Se debe permitir emitir y descargar el reporte de uso en formato PDF mediante el botón "Exportar a PDF". |
| **Pruebas de usuario:** |
| - Probar acceder al panel de administración de la plataforma sin haber iniciado sesión (falla). |
| - Probar acceder al panel de administración de la plataforma con un usuario que no tenga rol de administrador (falla). |
| - Probar consultar el reporte de uso como administrador y verificar que se muestren los totales de la plataforma: usuarios registrados, propiedades publicadas, contratos vigentes y pagos procesados en el mes (pasa). |
| - Probar consultar las métricas del período semestral y verificar que se muestren altas de usuarios, propiedades publicadas y contratos firmados junto con su variación porcentual frente al mes anterior (pasa). |
| - Probar visualizar el gráfico de barras "Actividad mes a mes" y verificar que contenga las series de Altas, Publicaciones y Contratos firmados para los últimos 6 meses (pasa). |
| - Probar visualizar el gráfico cuando el último mes está en curso y verificar que se muestre la nota aclaratoria de mes incompleto con la cantidad de días transcurridos (pasa). |
| - Probar verificar que en la sección "Indicadores de los beneficios esperados" se muestren el tiempo promedio entre postulación aceptada y firma completa y el porcentaje de contratos con al menos una firma remota (pasa). |
| - Probar verificar que en el "Embudo del período" se visualicen las cantidades de visitantes que buscaron, registros, solicitudes enviadas, solicitudes aceptadas, contratos firmados y contratos con garante (pasa). |
| - Probar emitir el reporte presionando el botón "Exportar a CSV" y verificar que se descargue un archivo CSV válido con los datos del reporte (pasa). |
| - Probar emitir el reporte presionando el botón "Exportar a PDF" y verificar que se descargue un archivo PDF válido con los datos del reporte (pasa). |
