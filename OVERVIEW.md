# AMD Token Lab Usage
What this plugin is

Adds an AMD Token Lab usage source to Paseo. Connect an AMD Token Lab API key
and the plugin reports that key's points budget as a usage card in the Paseo
Usage modal.

![AMD Token Lab card in the Paseo Usage modal](assets/screenshot.png)

## How it works

Connect through the Connect AMD Token Lab Command Center item. The plugin
validates the pasted key against the Token Lab model catalogue, stores it
locally, and later sends one minimal chat completion to the
OpenAI-compatible gateway. The gateway exposes the key's budget only through
response headers, so each refresh reads the limit, used, remaining, reset
time, and requests-per-minute values from those headers and renders them as
one points budget window and balance.

## Setup

Open the Connect AMD Token Lab item from Command Center and paste an AMD
Token Lab API key. Once the status shows Connected, open the Usage modal in
Paseo to see the AMD Token Lab card. Requires Paseo 0.17 or newer on the
daemon.

## What it reads and where

Reads the model catalogue from the AMD Token Lab gateway and sends a
1-token chat completion to read the budget and rate-limit response headers.
Stores the API key at
Stores the API key at
$XDG_DATA_HOME/paseo-amd-tokenlab-usage/cred.json (falling back to
~/.local/share/paseo-amd-tokenlab-usage/) with file mode 0600 and the last good
report at $XDG_DATA_HOME/paseo-amd-tokenlab-usage/snapshot.json with the same
mode. Every API call goes to api.tokenlab.amd.com by default unless
TOKENLAB_BASE_URL is set.

## Known limits

The gateway has no usage or balance endpoint, so a successful refresh costs a
tiny amount of points from the 1-token probe. A successful reading is cached
for five minutes, concurrent fetches share one probe, and failures wait sixty
seconds before retrying. After a failed refresh the last good report is shown
with its observation time for up to twelve hours. A rejected key or an ended
access period is reported immediately and is not cached. The plugin does not
read the AMD Token Lab dashboard, register models as a Paseo provider, or
schedule refreshes of its own.
