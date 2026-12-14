# Visor offline de Quintas de Otinapa

Descomprime el paquete completo y abre `index.html`. Los archivos JavaScript, la
cartografía y los datos de las parcelas están en la misma carpeta. El mapa, la
búsqueda, el filtro y la consulta de coordenadas funcionan desde el disco sin
servidor ni internet. El GPS depende del permiso del navegador y de que el
dispositivo pueda obtener su posición. En teléfonos que restringen la ubicación
en archivos locales, usa la versión de GitHub Pages desde su URL HTTPS
después de guardarla con una primera visita.

El visor abre en el predio. Aleja el mapa para ver la región de Durango y
Otinapa, o toca **Mi ubicación** para centrar la lectura GPS. Selecciona
un lote o un lugar para abrir su ficha y usa la búsqueda por lote o manzana.
Al abrir el visor, el navegador solicita ubicación. Una vez concedida,
aparecen la precisión estimada y, al seleccionar un destino, el rumbo y
la distancia en línea recta. Al acercar el mapa se leen manzanas, lotes
y los nombres de lugares registrados en el CAD.

**Audiolotes** usa locuciones en español incluidas en el paquete. Anuncia el
lote al seleccionarlo o detectarlo con el GPS. Algunos navegadores requieren
un primer toque para permitir la reproducción.

Las parcelas proceden de la clase Parcel de `01-12-2026.dwg`. Los 64 lotes con
estilo `LOTE VENDIDO` se muestran como vendidos. Los otros 726 lotes se muestran
con **Consultar disponibilidad**. Se incluyen las 71 parcelas restantes
del CAD, con áreas verdes, negocios hospitalarios, cuerpos de agua, reservas
y amenidades. Se exportan los contornos del DWG reproyectados a WGS 84,
sin simplificación adicional. Las vialidades y vértices del desarrollo
se omiten. El mapa regional conserva sus calles y carreteras de OpenStreetMap.

## GitHub Pages

La primera visita requiere internet. Espera a ver **Listo para usar sin
conexión**. En Android, abre el menú de Chrome y elige **Instalar app** o
**Añadir a pantalla de inicio**. En iPhone, abre el visor en Safari y elige
**Compartir → Añadir a pantalla de inicio**. Abre el icono una vez con
conexión y, cuando aparezca el mismo aviso, puedes probarlo en modo avión.

Las locuciones incluidas se generaron localmente con la voz neuronal
[Piper es_MX claude high](https://huggingface.co/rhasspy/piper-voices/tree/v1.0.0/es/es_MX/claude/high).

## Atribución del mapa base

`mapa-base.js` contiene datos © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright),
distribuidos conforme a la [Open Database License 1.0](https://opendatacommons.org/licenses/odbl/1-0/).
La base está separada de `proyecto.js`, que contiene los datos de Quintas de Otinapa.
