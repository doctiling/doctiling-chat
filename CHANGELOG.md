# Changelog — @doctiling/chat

Consumers (doctiling-web) pin tags; every entry is a tag.

## 0.35.0 — dentro de la app móvil, el chat se ve como la app

Con cualquier doctiling-studio que ya use 0.34. Fuera de la app nada cambia: ni el navegador ni el chat instalado.

- **Conversación como la del chat propio de la app**: barra sin línea, la pregunta en burbuja y la respuesta a todo el ancho,
  línea del día, hora, fuentes plegadas y numeradas, «Ver más» en las respuestas largas y el mismo cuadro para escribir.
- **Responder a un mensaje** y **copiar una respuesta**, que la app ya tenía. La cita viaja delante de la pregunta.
- **La tecla atrás de Android cierra el panel abierto** y no la conversación que está debajo.
- **Un botón + con las opciones**: nuevo documento, enfocar en un documento y limpiar la conversación.
- **Inicio como la pestaña «Bases»**: saludo, buscador, filtro por acceso y una tarjeta de color por base, con sus opciones.
  Lo escrito en el buscador también se puede preguntar a la última base abierta.
- Documentos, ajustes y paneles toman las medidas, el color de acento y los gestos de la app.
- Ahí dentro ya no se listan los pasos del agente de una respuesta terminada.
- **Corregido**: el chat no reconocía a la app (buscaba su nombre al principio del agente de usuario y va al final), así que
  el botón sin efecto del aviso de crédito, retirado en 0.34.1, seguía saliendo.

## 0.34.1 — el aviso de crédito dentro de la app

- **El aviso de crédito agotado ya no muestra «Abrir» dentro de la app móvil**: el botón lleva a los planes, que las tiendas no
  dejan abrir ahí, así que no hacía nada. En el navegador sigue igual.

## 0.34.0 — reportar una respuesta

Con doctiling-studio 0.138.0 o superior. El chat público todavía no lo ofrece.

- **«Reportar» bajo cada respuesta del agente**: la persona dice si es ofensiva o si tiene información equivocada, sin salir
  del chat. Lo recibe quien es dueño de la base o, si la base es propia, quien administra Doctiling. Google Play lo exige
  para la app móvil, que ahora muestra este chat.

## 0.33.0 — imágenes de los documentos en las respuestas

Con doctiling-studio 0.134.0 o superior, también en el chat público.

- **Una respuesta muestra las imágenes de los documentos que cita**; antes salía su código Markdown. El chat público
  las lee por su propio enlace, sin sesión.
- Una imagen alojada en otro sitio queda como enlace: no se carga sola. Si una imagen no se puede leer, queda su
  descripción.

## 0.32.0 — instrucciones para visitantes en vez del prompt del chat

Para doctiling-studio 0.130.0 (web spec 106). Con un servidor anterior se comporta como antes, sin el campo nuevo.

- **«Configuración del chat» ya no tiene prompt propio**: el único prompt del agente es el de la base (menú de la base
  › instrucciones). Studio pasó el texto que tuviera el prompt del chat al final del prompt de la base.
- **Campo nuevo «Instrucciones para visitantes»**: solo lo recibe el chat público, sumado al prompt de la base.

## 0.31.0 — aviso de lectura dudosa al convertir

- **Antes de crear un documento, el chat avisa si su lectura puede tener errores** (doctiling-web 0.128.3): dice qué
  páginas comparar con el original y deja elegir entre crear el documento o no crearlo. Con una versión anterior del
  servidor se comporta como antes.

## 0.30.0 — referencias como chips

Necesita un `@doctiling/ui` con `molecules/reference-chip` (doctiling-web 0.126.0).

- **Cada referencia de una respuesta es un chip con su ícono** (web spec 103 FR-011): documento de la base, página
  web, teléfono, correo, lugar, video o enlace. Los enlaces `tel:` y `geo:` ya no se pierden.
- **Varias fuentes citadas juntas son un solo chip** («dolarhoy.co +1») que abre la lista al pasar el cursor o
  tocarlo; un teléfono, correo, lugar o video va siempre suelto.
- Las respuestas viejas también se ven así, y los `[web:1]` que quedaron guardados ya no aparecen.

## 0.29.3 — citas de la web como chip

- **Las citas de la web se ven como un chip con el sitio** (web spec 103, doctiling-web#656): un enlace a un pasaje
  se muestra como una pastilla con el sitio (`dolar-colombia.com`) que abre la página en el pasaje citado; al pasar
  el cursor muestra las primeras palabras del pasaje.

## 0.29.2 — el chat dentro de la app móvil

- **El texto de ayuda de la caja de preguntas no se corta en el teléfono**: queda en una línea con puntos
  suspensivos; lo que escribes sigue haciendo crecer la caja (#59).
- **Sin margen de más arriba y abajo dentro de la app móvil**: el espacio de la muesca y de la barra del sistema
  solo se reserva cuando el chat está instalado como app (#61).

## 0.29.1 — segunda pasada del QA del 2026-12-07

- **Las notificaciones de un dispositivo se pueden desactivar**: después de activarlas, el panel de notificaciones
  dice que el dispositivo las recibe y ofrece «Desactivar». Antes no había vuelta atrás desde el chat.
- **Un turno detenido ya no deja una burbuja vacía**: si el agente no llegó a escribir, la burbuja lo dice.

## 0.29.0 — editar trabajos, fuentes siempre, sugerencias en todo modo (doctiling-web ≥ 0.113.0)

- **Editar un trabajo programado desde el chat**: nombre, instrucciones y horario (todos los días, una vez por semana
  o cada N horas). Lo que el trabajo puede escribir sigue decidiéndose en el estudio.
- **Las fuentes aparecen aunque el agente no las haya vuelto a leer**: una respuesta que cita documentos leídos en un
  turno anterior muestra igual sus chips de «Fuentes».
- **Sugerencias de seguimiento en cada respuesta**, en cualquier modo (el servidor las pide desde web 0.113.0).

## 0.28.0 — brechas del QA del 2026-12-07 (doctiling-web ≥ 0.112.0)

- **Las citas llevan al lugar citado**: el enlace de un bloque o de una fila abre el documento en ese bloque o fila
  y lo resalta un momento. Las marcas «[1]» de una respuesta ahora son enlaces a su fuente, y cada fuente lleva su
  número.
- **El chat responde en su idioma**: la pregunta viaja con el idioma del chat, así el agente y los rechazos de la
  base (mensaje muy largo, regla de bloqueo) no salen en el idioma del navegador.
- **La conversación sigue hasta el final**: lo que aparece bajo una respuesta después de ella (fuentes, mantener /
  deshacer, la tarjeta de un trabajo, el botón de escuchar) ya no queda cortado.
- **Trabajos programados**: el horario se lee en palabras («cada lunes a las 8:00») y un trabajo se elimina desde el
  chat, con confirmación. Editarlo sigue siendo en el estudio.
- **Editor**: al tocar un bloque, el cursor queda dentro del editor.
- **Un documento sin contenido lo dice**, con el botón para escribirlo, en vez de un panel en blanco.
- El recorrido ya no promete sugerencias de seguimiento en cada respuesta (solo existen en modo Dialogar).

## 0.27.0 — trabajos programados en el chat (doctiling-web ≥ 0.110.0)

- **Trabajos programados en el chat**: el menú de la base muestra sus trabajos con su estado, horario y próxima
  ejecución; el dueño o un administrador los activa o pausa ahí mismo. Cuando el agente propone un trabajo, aparece
  bajo su respuesta con su estado y el botón «Activar».
- Incluye 0.26.1 (alertas compactas en el teléfono).

## 0.26.1 — alertas más compactas en el teléfono

- **La acción de una alerta ya no ocupa media notificación**: arriba se ven el título y el mensaje a todo lo ancho,
  la acción va en una píldora compacta debajo y hay un botón pequeño para cerrar. En la bandeja, cada alerta usa la
  misma píldora.

## 0.26.0 — el idioma de tu cuenta en todos los dispositivos, el editor a todo lo ancho (doctiling-web ≥ 0.109.0)

- **El idioma es el de tu cuenta**: el chat lo lee al abrir y lo guarda al cambiarlo, así la app instalada en el
  teléfono (que tiene sus propias cookies) muestra el idioma que elegiste en el studio o en otro dispositivo.
- **El editor usa todo el ancho del teléfono**: el número del bloque va arriba, no en una columna al lado.

## 0.25.0 — editar con el editor del studio (doctiling-web ≥ 0.108.0)

- **Nuevo punto de unión `renderEditor`**: el host presta su editor para el bloque que se edita. En el studio es el
  mismo editor de siempre (texto con formato, menú de negrita, listas y enlaces, tablas y tareas), en el idioma del
  chat; sin él, el chat muestra el campo de texto. El Markdown completo sigue a un toque.

## 0.24.2 — el editor se desplaza en el teléfono (doctiling-web ≥ 0.107.2)

- **El editor de texto y el de tablas se desplazan en el teléfono.** El bloqueo de desplazamiento de la hoja del
  documento seguía activo debajo y cancelaba cada desplazamiento dentro del editor.
- **Una tabla ancha se desplaza de lado** en vez de apretar sus columnas en filas muy altas.

## 0.24.1 — el idioma se mantiene, editar y ver tablas en el teléfono (doctiling-web ≥ 0.107.1)

- **El idioma elegido se mantiene**: el chat usa la elección guardada (la misma cookie del studio) y el selector la
  cambia sin salir de la app; antes, en el teléfono, volvía al idioma con el que se instaló.
- **Un bloque largo ya no atrapa el teléfono**: el campo llega hasta media pantalla y se desplaza por dentro, con sus
  botones arriba.
- **Tablas en el teléfono**: cada fila es una tarjeta con sus columnas; la nueva fila es un pequeño formulario.

## 0.24.0 — editar por bloques, tablas con lápiz, abrir lo creado (doctiling-web ≥ 0.107.0)

- **El editor de texto edita por bloques**, como el studio: cada bloque se lee como texto y al tocarlo se vuelve un
  campo; «+» agrega un bloque entre dos y la papelera quita uno. El Markdown completo queda a un toque. Al guardar,
  los bloques sin cambios conservan sus vectores e historial.
- **Una tabla se lee como tabla** y se edita después del lápiz, en una ventana a pantalla completa.
- **Convertir o generar abre el documento** de inmediato (la lista de documentos cuando son varios), sin la pregunta
  de indexación: se indexa si «Indexar automáticamente» está encendido en el dispositivo.
- **Generar por IA muestra solo el progreso** mientras redacta, no el Markdown a medio escribir.

## 0.23.0 — editar tablas, ocultar la lista de bases (doctiling-web ≥ 0.105.2)

- **Editar una tabla desde el chat**: quien puede editar el documento cambia celdas según el tipo de columna (texto,
  número, fecha, opciones, casilla), que se guardan al salir de la celda. También agrega filas desde una línea nueva y
  elimina filas con confirmación. Una tabla bloqueada se puede leer, no cambiar.
- **Ocultar la lista de bases** en el escritorio, con un botón a su derecha. Vuelve desde una franja angosta a la
  izquierda, y el dispositivo lo recuerda.
- **«Trabajando en una petición» ya no se queda pegado**: cuando termina un turno que escribió un documento, la lista
  de bases vuelve a preguntar al servidor.
- El editor manual abre con el cursor en el texto.

## 0.22.3 — el editor abre con el cursor en el texto (doctiling-web ≥ 0.104.1)

- Al abrir el editor manual, el cursor va directo al texto. Antes quedaba en el botón cerrar y su tooltip «Cerrar»
  tapaba el switch «Indexar automáticamente».

## 0.22.2 — instalar es obligatorio solo en el teléfono (doctiling-web ≥ 0.104.0)

- La pantalla «Instala Doctiling Chat» bloquea solo en el teléfono o la tableta. En el escritorio el chat se abre
  directo, también desde el studio, y la lista de bases sigue ofreciendo «Instalar la app» sin bloquear.
- Un iPad se reconoce por sus puntos táctiles, no por el evento `ontouchend`, así que un Mac ya no pasa por iPad.

## 0.22.1 — el editor respeta «Indexar automáticamente» (doctiling-web ≥ 0.104.1)

- El editor manual tiene el switch **«Indexar automáticamente»**. Es la misma preferencia del dispositivo que se usa
  al subir y al volver a convertir en el studio. Apagado, los cambios se guardan pendientes de indexar y el aviso lo
  dice. Encendido (por defecto), solo se reindexan los bloques que cambiaron.

## 0.22.0 — gestionar desde el chat, instalar y sin conexión (doctiling-web ≥ 0.104.0)

- **Crear una base desde la búsqueda**: si nada coincide, «Crear la base «…»» abre el formulario con ese nombre.
- **Eliminar la base** (solo el dueño), en el menú ⋮: advertencia de lo que pasa y, después, escribir el nombre de
  la base para confirmar. Va a la papelera con sus documentos.
- **Eliminar un documento** desde su lectura, con confirmación (a la papelera), y **editarlo a mano** en Markdown en
  una ventana completa, con vista previa; si el documento cambió mientras se editaba, se avisa y se recarga.
- **Eliminar todas las notificaciones**, con confirmación.
- **Escritorio**: «Ir al estudio» al pie de la lista de bases, en la misma ventana.
- **Recorrido** del chat (inicio y conversación), una vez por dispositivo; «Ver el recorrido» en Ajustes.
- **Instalar primero** (prop `requireInstall`): fuera del modo instalado una pantalla pide instalar el chat
  (botón del navegador o pasos en iOS); solo deja seguir en el navegador si este no puede instalar.
- **Sin conexión** (constitución 2.1.0): el service worker guarda lo último leído (bases, documentos,
  conversaciones, notificaciones) y lo muestra sin red con el aviso de sin conexión; la app abre sin red desde la
  página guardada. La copia se borra al cerrar sesión y ante un 401.

## 0.21.1 — avisos en primer plano

- Una notificación que llega con el chat abierto (alerta o recordatorio del agente, job, límite) aparece al frente:
  un aviso con su mensaje y el botón de acción, no solo el contador de la campana.

## 0.21.0 — notificaciones en el chat (doctiling-web ≥ spec 095)

- **Campana con contador** en la lista de bases (y en la conversación en el teléfono): abre las notificaciones de la
  persona — alertas y recordatorios del agente con su mensaje y un botón a lo que hay que hacer, jobs terminados,
  límites y enlaces — las mismas del estudio. La acción abre el documento o la conversación **dentro del chat**;
  marcar todo como leído y quitar una. Se actualiza en vivo; el contador sale del stream sin una petición extra.
- **Push en este dispositivo**: botón «Activar notificaciones en este dispositivo» en el panel; el service worker del
  chat muestra el push (salvo con el chat en pantalla) y al tocarlo abre la pantalla del chat que corresponde.
- El chat público no tiene notificaciones.

## 0.20.1 — herramientas del chat coherentes con la pestaña Herramientas (doctiling-web ≥ 0.100.1)

- La configuración del chat lista solo las **herramientas personalizadas encendidas en la base** (pestaña Herramientas
  del estudio) y cuenta las apagadas; si no hay ninguna encendida lo dice y no ofrece nada que marcar. Antes mostraba
  todas, en gris, sin explicar por qué.
- Mismo título y explicación que el estudio: «Herramientas personalizadas del chat», qué hace «Elegir herramientas».
- La habilidad por defecto solo ofrece skills encendidas en la base.

## 0.20.0 — el chat es un sistema propio: opciones de la base, wiki y chat público adentro, y todo al día (doctiling-web ≥ 0.100.0)

- **Nada lleva al estudio** salvo «Ir al estudio» en Ajustes. El menú ⋮ de la base edita aquí mismo los **tokens MCP**
  (dueño: crear para toda la base, de lectura o escritura, ver y revocar; el token se muestra una vez) y la
  **configuración del chat** (instrucciones del chat, habilidad, herramientas, largo máximo, citas, reglas y días que
  dura una conversación). Un documento recién creado se abre en el chat.
- **Wiki y chat público dentro del chat**, navegables y con flecha para volver; ya no abren otra ventana (que dejaba
  sin salida a la app instalada). Botón **Compartir** en ambos y en el propio chat público: compartir del teléfono,
  copiar enlace, WhatsApp, X, LinkedIn, Facebook y correo.
- **La cabecera de la lista** es solo el ícono de Doctiling, que lleva al inicio del chat.
- **Al día**: un documento abierto que se borra lo dice (antes seguía la copia vieja), el conteo de documentos de la
  lista se actualiza solo, y crear un documento o deshacer un turno actualiza todas las listas de la base.
- **Paneles más limpios**: sin la línea sobre el título y sin el anillo en la ✕ al abrirlos (con teclado sigue apareciendo).
- **Borrar un bloque** se aprueba viendo lo que dice el bloque, no su código.
- **Conversación vencida o larga** (doctiling-web spec 094): aviso cuando el servidor borró una conversación sin uso, y
  sugerencia de empezar otra a partir de 40 mensajes.

## 0.19.0 — crear bases desde el chat, menú ⋮ de la base y cierre de sesión que sí cierra (doctiling-web ≥ 0.99.0)

- **Nueva base** se crea en el chat: nombre e **instrucciones del agente** (opcional); lo demás queda con los valores
  por defecto del estudio. El límite del plan o un rol sin permiso se explican en el mismo formulario.
- **Menú ⋮** en la cabecera de una base: wiki y chat público (antes íconos sueltos) y, para quien la administra,
  **Instrucciones del agente** (se editan aquí), **Tokens MCP** y **Configuración del chat** (se abren en el estudio).
  Documentos y Limpiar siguen como botones.
- **Ícono de Doctiling** junto a «Bases de conocimiento».
- **Cerrar sesión** envía un formulario al estudio, que cierra la sesión en el servidor: antes un refresco de la sesión
  podía volver a escribir la cookie y la persona seguía dentro.

## 0.18.0 — el chat en el teléfono: cabecera fija, nueva base, ir al estudio e instalar

- **La cabecera ya no se va** al desplazar ni al abrir el teclado: la pantalla del chat queda fija y sigue lo visible.
- **Nueva base** en la lista (y en la lista vacía): pide el nombre y abre el diálogo de crear del estudio con él
  escrito (`/kb?new=`). Crear y su permiso siguen siendo del estudio.
- **Ajustes**: botón **Ir al estudio** junto a «Cerrar sesión»; si el navegador no ofrece instalar (iOS, o Chrome tras
  un rechazo), explica cómo instalar desde el menú. El botón **Instalar** aparece también en la lista del teléfono.
- **Barra Buscar / Preguntar** en el teléfono: el botón queda sólo con el ícono (no salta de línea) y la ayuda de
  teclado (Enter, ⌘K) se muestra sólo en escritorio. El texto de bienvenida es más pequeño.
- Los botones **Cerrar** (✕) ya no muestran tooltip al abrir un panel.
- Al llegar al chat se ve la bienvenida de inmediato, con la lista en esqueleto, en vez de «Cargando…».

## 0.17.0 — compartir hacia el chat, accesos directos y contador en el ícono

- **Compartir → Doctiling Chat** desde otra app (Android y Chrome de escritorio con la app instalada): un texto o un
  enlace abre el inicio en **Preguntar** con lo compartido ya escrito; eliges la base y envías. No se sube ni se guarda
  nada al compartir.
- **Accesos directos** al mantener presionado el ícono: Preguntar, Buscar y Ajustes.
- **Contador en el ícono** de la app instalada: cuántas bases esperan tu confirmación. Desaparece cuando no queda
  ninguna.
- **Ícono nuevo**: el de Doctiling (las cuatro baldosas) con la roja convertida en burbuja de chat, con bordes
  suaves. **Pantalla de arranque en iPhone**: el ícono sobre el fondo de la app, en vez de una pantalla en blanco
  (requiere doctiling-web que declare `appleStartupImages()` y `appleTouchIcon()`).

## 0.16.0 — el inicio del chat es como el del studio; la cabecera enlaza a la wiki y al chat público (doctiling-web ≥ 0.89.0)

- El inicio muestra la bienvenida del studio: título, tarjeta con los pasos y la barra **Buscar / Preguntar**. Buscar
  encuentra bases por nombre y documentos por título; Preguntar abre la base elegida y envía la pregunta. En el
  teléfono la bienvenida va sobre la lista de bases y la barra queda fija abajo.
- La cabecera de una base ya no tiene «Compartir»: enlaza a su **wiki** y a su **chat público** cuando existen, en
  una pestaña nueva.
- Requiere `@doctiling/ui` con `WelcomeHero`, `WelcomeShowcase` y `PromptComposer`, y `wikiId` / `publicChatSlug` en
  `/api/chat/knowledge-bases` (doctiling-web 0.89.0).

## 0.15.0 — el chat edita el documento abierto, con Mantener / Deshacer (doctiling-web spec 086, ≥ 0.74.0)

- El agente sabe qué documento está abierto junto al chat: «otra fila», «esta tabla» o «este párrafo» se refieren a
  él sin tener que nombrarlo. Encima de la caja se ve «Abierto: <título>».
- Bajo cada respuesta que cambió documentos aparece «El agente cambió «…»» con **Mantener** y **Deshacer**, como el
  puntero del studio pero sin puntero. Deshacer vuelve a como estaba antes de esa respuesta; lo que otra persona
  cambió después se conserva y se avisa. Los borrados siguen pidiendo confirmación antes de hacerse.
- El panel del documento tiene «Volver a documentos», un botón para ampliarlo y un borde que se arrastra (o se
  mueve con las flechas) para cambiar su ancho; el ancho se recuerda en este dispositivo.

## 0.14.1 — los pasos del agente se pliegan, como en el studio

- En una respuesta terminada, los pasos del agente («Buscando…», «Leyendo un documento…») quedan plegados bajo
  «Pasos del agente (N)»; la respuesta se lee primero. Mientras responde, los pasos siguen a la vista.

## 0.14.0 — el chat dice la causa de cada error (doctiling-web spec 085, ≥ 0.66.0)

- Si el servidor rechaza un envío por cuota, crédito de IA o demasiadas solicitudes, el aviso dice esa causa en
  lugar de «No se pudo enviar». Una respuesta sin código (una página de la plataforma) se interpreta por su estado.
- Si la conexión se corta a mitad de una respuesta, la respuesta queda marcada como incompleta y se avisa.
- Al convertir, un archivo de más de 25 MB o de un tipo no admitido se rechaza antes de subirlo, con el límite en el
  mensaje. Nuevas causas: archivo con contraseña, archivo dañado, servicio no disponible.
- El chat público sin conexión muestra «Reintentar» en vez de quedarse en «Cargando…».

## 0.13.0 — citas y fuentes como en el studio (doctiling-web spec 082 US5, ≥ 0.64.0)

- Las citas muestran siempre el título real del documento, nunca el que escribió el modelo, y sin restos como
  «[1]», «› block-5» o «#block-6».
- Bajo cada respuesta aparecen las fuentes que cita; los demás documentos que consultó quedan plegados en
  «Consultados». Si la respuesta no cita nada, se muestran todos los documentos leídos.

## 0.12.0 — aviso de retención en el chat público (doctiling-web ≥ 0.59.0)

- Modo público: si la instancia guarda el texto de las preguntas de los visitantes (`contentNotice` en la
  información del chat), la conversación lo dice antes de la primera pregunta y cuántos días se guarda, y deja de
  decir que el historial vive solo en el navegador. Sin ese campo no cambia nada.

## 0.11.1 — voz natural, citas que no se leen en voz alta, aviso anti-bots en el pie (doctiling-web ≥ 0.52.2)

- Leer en voz alta elige la voz más natural del dispositivo para el idioma (misma elección que el studio) en vez de
  la voz por defecto del sistema, que a menudo es una voz compacta o robótica.
- La lectura en voz alta ya no dice las citas: se quitan `doc:ID`, `#bloque`, `[#2]` y `› #2`; de `"Título" (doc:ID)`
  se lee solo el título.
- Modo público: el pie del chat lleva el aviso de reCAPTCHA, para que el host oculte el sello flotante que tapaba el
  botón de enviar.

## 0.11.0 — modo público: el chat de una base para quien tenga el enlace (spec 074, doctiling-web ≥ 0.52.0)

- `ChatApp` acepta `publicChat: { slug, getHumanToken? }`: una sola base, sin inicio de sesión, contra
  `/api/public/chat/{slug}` (doctiling-web). Sin lista de bases ni de documentos, sin compartir, sin crear
  documentos ni tiempo real; se puede abrir la fuente de una cita.
- El historial del visitante vive solo en su navegador (localStorage por enlace, últimos 100 turnos; en memoria si el
  navegador no permite guardar). Cada pregunta lleva los últimos 12 turnos en texto y una verificación anti-bots que
  pide el host. «Limpiar conversación» borra el historial de ese navegador.
- Avisos propios para los rechazos del servidor: verificación humana, límite por visitante, tope diario y enlace
  apagado o regenerado («Este chat no está disponible»).
- Escritorio: la conversación ocupa todo el ancho de la ventana (ya no queda una franja vacía a la derecha).

## 0.10.0 — la lista y el documento abierto se actualizan solos (spec 072, doctiling-web #276)

- Un documento que el agente crea o cambia desde la conversación aparece en la lista de documentos y en el panel
  del documento abierto sin recargar la página.
- Con el studio en tiempo real (`GET /api/realtime?kb=…`, doctiling-web ≥ 0.50.0), la lista también sigue los
  cambios hechos fuera del chat (otro miembro, un job, el indexado/OCR) y el documento abierto se refresca sin
  perder el lugar de lectura. Tras una caída de red o un deploy, vuelve a cargar lo que ve.
- Si el servidor no tiene tiempo real (responde 404), todo sigue como antes.

## 0.9.3 — error «respuesta vacía» con su propia frase (QA del agente, doctiling-web #277)

- Si el agente no produce respuesta ni después del reintento del servidor, el chat muestra «El asistente no produjo
  una respuesta esta vez…» (código `empty_answer`) en vez de «Algo salió mal».

## 0.9.2 — un texto con nodos se convierte en grafo (re-certificación del agente, doctiling-web #271)

- Al convertir un archivo de texto que lista nodos y flechas (`A -> B`, `A → B`), el servidor ya trae el grafo
  construido y el chat crea un **documento de Grafo** en vez de uno de Texto. Sin grafo en la respuesta, todo sigue
  igual (texto o tabla).

## 0.9.1 — confirmación al agregar bloques y error «IA no disponible» (QA del agente, doctiling-web #261, #262)

- Cuando pides una edición y el agente quiere **agregar bloques** al final de un documento, la tarjeta de
  confirmación lo dice con su propia frase en vez del texto genérico.
- Si el servidor no tiene ningún proveedor de IA con clave, el chat muestra «El asistente no está disponible…»
  (código `provider_unavailable`) en vez de «Algo salió mal».

## 0.9.0 — tema claro/oscuro y zona horaria por persona (spec 068 de doctiling-web, US6)

- **Tema** en Ajustes: claro, oscuro o el del dispositivo (FR-028..030). Es una preferencia del dispositivo
  (`localStorage`, clave `doctiling-chat:theme`), se aplica de inmediato sin recargar, sigue al sistema mientras
  esté en «Dispositivo» y se pone en `<html>` antes del primer pintado. El estudio aporta los tokens: el chat solo
  alterna la clase `dark`.
- **Zona horaria** en Ajustes: selector IANA con «Zona de la instancia» = null, leído y guardado en
  `GET/PUT /api/me/timezone` (ruta del estudio, misma sesión). Un 404 sin cuerpo fuera de `/api/chat/*` ya no se
  toma por «chat no habilitado».

## 0.8.1 — resaltados y citas a bloque (spec 059 de doctiling-web)

- Un texto resaltado en el editor (`==así==`) se muestra resaltado en las respuestas y en los documentos del chat,
  también cuando el resaltado contiene negrita o un enlace; ya no se ven los signos `==`. Una igualdad
  (`a == b`) sigue siendo texto.
- Cuando el agente cita un bloque concreto de un documento (`doc:ID#block-3`), la cita se lee «Guía › bloque 3» y
  abre el documento.

## 0.8.0 — leer por partes se ve como una sola lectura (spec 058 de doctiling-web)

- El agente ahora lee un documento grande por su índice y por partes. La actividad de un turno muestra **una línea
  por documento leído**, en el lugar de su primera lectura, aunque haya leído varias partes; los demás pasos siguen
  uno por línea. En vivo, los puntos de «escribiendo» siguen a la línea de la lectura en curso.

## 0.7.1 — un bloque de código pegado a una frase abre su propio bloque

- Una respuesta guardada con un ```` ```mermaid ```` pegado al final de una frase («…fuente.```mermaid») se leía
  como texto corrido y su cierre se tomaba por una apertura, que se tragaba el resto del mensaje. Ahora la cerca
  siempre abre en su propia línea, también en conversaciones ya guardadas (el servidor deja de pegarlas: web 0.33.1).

## 0.7.0 — diagramas, voz y entrada móvil (spec 057 de doctiling-web)

- **Los diagramas se dibujan.** `ChatApp` acepta `renderCode(lang, source)`: el estudio dibuja con su propio
  renderizador los bloques con lenguaje (Mermaid y sus palabras clave). Sin la prop, o si devuelve `null`,
  el bloque sigue siendo código.
- **Escuchar.** Cada respuesta del agente y cada documento citado se pueden leer en voz alta con la voz del
  dispositivo (pausa, reanudar, detener); el código, los diagramas y las tablas no se leen. «Voz» en Ajustes
  lee en voz alta las respuestas nuevas (nunca el historial). Sin voz en el navegador no aparecen controles.
- **Entrada móvil.** El chat guarda en el navegador si la persona entró por el chat o eligió el estudio
  (`entry` en las preferencias, mismo origen que el estudio); «Abrir el estudio» en Ajustes lo fija en estudio.
  Un tenant sin chat queda en estudio.

## 0.6.4 — una cita a una entidad de un grafo se lee con su nombre

- El agente puede citar una entidad de un grafo como `doc:ID#Entidad "Título"` (doctiling-web, notebook 84 §6).
  El chat enlaza el documento y lo rotula «Título › Entidad»; el `#Entidad` nunca queda suelto en el texto.

## 0.6.3 — el reintento pedido al agente se lee como tal

- Cuando el bucle del agente devuelve un error y exige volver a llamar (web 0.28.4, «Reintento pedido»),
  la línea de actividad lo muestra con ese texto y la herramienta fallida, en vez del genérico «Trabajando…».

## 0.6.2 — una cita con el título en lugar del id no enlaza a un 404

- Cuando el modelo escribe `doc:Grafo de conceptos …` (el título donde va el id), la palabra ya no se
  toma como id ni se enlaza a «Este documento ya no está en la base»: se muestra el texto sin el prefijo.
  Un id real lleva dígito o guion (`<base>-<uid>`); `citedDocumentIds` también lo ignora.

## 0.6.1 — una cita siempre se lee por su título

- Una respuesta que nombra el documento y lo cita entre paréntesis (`"Título" (doc:ID)`) se muestra como un
  solo enlace con el título; una cita sin título se lee como «documento», nunca como el id
  (`src/lib/citations.ts`, doctiling-web #137).

## 0.5.0 — compartir, agrupar por acceso y cabecera de la lista sin truncar

- **Compartir** (cabecera de la conversación, icono `Share2`): abre la hoja de compartir del sistema con el
  nombre de la base y la URL de su conversación (`navigator.share`); sin ella copia el enlace y avisa
  ("solo quien tenga acceso podrá abrirlo"). Cerrar la hoja no avisa de nada; si tampoco hay portapapeles,
  error traducido. El enlace no concede nada: el servidor sigue decidiendo el acceso (`src/lib/share.ts`).
- **Agrupar por acceso** (cabecera de la lista, icono `Layers`, `aria-pressed`): secciones "Gestionas"
  (owner/admin), "Colaboras" y "Solo lectura", con recuento y encabezado fijo; los grupos vacíos no se
  pintan y la insignia de rol se omite dentro de un grupo. Preferencia local `groupBy` (`src/lib/storage.ts`).
- **Cabecera de la lista**: el título "Bases de conocimiento" ya no se trunca en la columna de 320 px;
  pasa a dos líneas (`text-balance`) y los botones quedan arriba a la derecha.
- Tests: `tests/screens/Conversation.share.test.tsx`, agrupación y título en `KnowledgeBases.test.tsx`.

## 0.4.0 — lista de documentos, menciones `@` y permisos visibles

- **Documentos de la base** (`GET …/knowledge-bases/{kbId}/documents`, solo lo que la persona puede leer):
  nueva pantalla `src/screens/Documents.tsx` con icono por tipo, insignia "Privado" en los propios privados,
  aviso "Sin indexar" cuando `indexed=false`, caja de filtro (sin distinguir mayúsculas ni acentos) y
  apertura del documento en lectura al tocar (`/kb/:id/doc/:docId`). Móvil: ruta `/kb/:id/docs` desde el
  icono "Documentos" de la cabecera. Escritorio: el mismo icono alterna la lista en el panel lateral, en el
  lugar de la fuente; las dos columnas no cambian. La lista se pide una vez por base y se guarda en memoria
  (`src/lib/documents.tsx`, dentro de `ChatProvider`) para el selector de menciones.
- **Menciones `@`** en el composer: `@` abre un selector (listbox) filtrado por el texto tras la `@`,
  ↑↓/Enter/Esc en escritorio, toque en móvil; elegir inserta un chip `@Título` sobre la caja y quita el
  `@…` del texto; los chips se quitan con un toque; el envío pasa `{ query, referencedDocumentIds }`
  (`turn.content` sigue siendo solo la pregunta) y los chips se vacían. La pregunta muestra las
  referencias como etiquetas. Máximo 10; la undécima muestra un aviso traducido. La pista bajo el composer
  menciona `@`.
- **Solo lectura**: cuando `session.access.canWrite === false`, insignia "Solo lectura / Read-only" en la
  cabecera con tooltip (el agente puede leer y buscar, no cambiar la base) y placeholder del composer
  acorde; con `canWrite === true` o sin `access` no hay insignia. El servidor decide; nada más cambia.
- Tipos nuevos en `src/lib/api.ts`: `DocumentListItem`, `SessionAccess`, `TurnReference`, `MAX_REFERENCES`,
  `AgentBody.referencedDocumentIds`, `api.documents()`. Ruta nueva `documents` y `paths.documents()`.
- Tests `[TS-461]` documentos, `[TS-462]` menciones, `[TS-463]` solo lectura (móvil y escritorio).

## 0.3.0 — layout de escritorio a dos columnas desde 768 px; móvil sin cambios

- Desde `md` (≥ 768 px, decidido por tamaño de viewport con `matchMedia`, nunca por user agent): columna
  izquierda de 320 px con la lista de bases (refrescar, ajustes, instalar; base abierta resaltada, navegable
  con teclado) y columna derecha con la conversación de `/kb/:id`, los Ajustes en `/settings` o el estado
  vacío "Elige una base para empezar" en `/` y `/kb`. Rutas y `basePath` sin cambios.
- Conversación en escritorio: contenido centrado a 760 px, composer dentro de la columna, Enter envía y
  Shift+Enter inserta salto de línea. La fuente citada se abre en un panel lateral de 420 px
  (`role="complementary"`) en lugar del bottom sheet.
- Móvil (< 768 px): navegación apilada, composer con safe-area y bottom sheets exactamente como antes; Enter
  inserta salto de línea y solo el botón Enviar envía.
- Nuevo `useMediaQuery` (`src/lib/media.ts`, SSR-safe) y helper de tests `setViewport('mobile'|'desktop')`.

## 0.2.0

- El chat es un paquete React compilado dentro del studio (spec 045, enmienda 2026-10-07).
