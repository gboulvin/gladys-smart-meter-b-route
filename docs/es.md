# Smart Meter B Route

Lee un contador eléctrico japonés **Route B** desde Gladys: potencia instantánea (W), energía acumulada (kWh) y corrientes de las fases R/T (A). Todo queda en su red local: el contador se alcanza por Wi-SUN mediante un dongle USB.

## Instalación

1. Solicite el servicio **Route B** a su compañía eléctrica: le enviará un **ID** de 32 caracteres y una **contraseña** de 12 caracteres.
2. Conecte un dongle USB Wi-SUN (tipo ROHM BP35A1 / RL7023) a la máquina que ejecuta Gladys, al alcance del contador.
3. Exponga el dongle al contenedor de la integración (por ejemplo `/dev/ttyUSB0`) y compruebe que el usuario `node` puede leerlo y escribir en él.
4. Instale la integración desde la tienda de Gladys.

## Configuración

- **Puerto serie**: ruta del dongle en el contenedor (por defecto `/dev/ttyUSB0`).
- **ID de Route B** y **contraseña**: se guardan como secretos.
- **Intervalo de actualización**: de 60 a 3600 segundos.
- **Umbral de potencia**: potencia en W por encima de la cual se activa el disparador de escena (0 lo desactiva).

Use **Probar la conexión**: unirse a la red del contador puede tardar alrededor de un minuto.

## Uso

El contador aparece en la pantalla de descubrimiento en cuanto responde (identificador basado en su número de serie, por tanto estable). Añádalo para obtener el historial de potencia, energía y corriente.

### Escenas y paneles

- Disparador **Umbral de potencia superado**: se activa cuando la potencia cruza el umbral hacia arriba (variables: potencia, umbral).
- Disparador **Contador sin conexión**: se activa una vez cuando el contador deja de responder tras 3 lecturas (variable: lecturas fallidas).
- Acción de escena **Leer el contador ahora**: devuelve la potencia y la energía.
- Widget **Contador inteligente**: potencia y energía en directo, estado de conexión, última lectura y botón «Leer ahora».

## Ayuda

No se encuentra nada: compruebe el ID, la contraseña y el alcance del dongle. El dispositivo USB debe ser legible por el contenedor. Informe de los problemas en el repositorio de GitHub de la integración.
