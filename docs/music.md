# Music

The app writes its own music while it plays, and needs nothing for it. It can also play music from elsewhere: live stations, playlists of a Navidrome, and the speakers of the house through Music Assistant.

What is set up here appears under *Settings*, *Sound*, *What plays*. With *What goes with the theme* the music changes with the theme. If a stream does not come, the app plays its own music and tries again after a minute.

```yaml
music:
  stations:
    - name: Drone Zone
      url: https://ice4.somafm.com/dronezone-128-aac
      page: https://somafm.com/dronezone/
      theme: aquarium
  navidrome:
    url: http://navidrome.media.svc:4533
    credentialsDir: /run/navidrome      # the fields `username` and `password`
    playlists: [Evening, Deep blue]     # leave it out for all that this user sees
    themes: { night-desk: Evening }
  musicAssistant:
    url: http://music-assistant.home.svc:8095
    secret: apps/music-assistant        # the field `token`
    players: [Kitchen]                  # leave it out for all
    themes: { planets: Deep Space One }
```

A login is a `secret` in OpenBao or a `credentialsDir`, as for [sources](sources.md). A theme is `planets`, `aquarium`, `night-desk` or `blueprint`.

## Stations

Any stream that a browser can play, over HTTPS. The browser opens it itself, so the station sees the address of whoever listens. The page may fetch sound from the stations in the config and from nowhere else.

These went with the themes when they were tried. Whether you may use a station, and how, is between you and the station. Many live on donations.

| Theme | Station | Stream |
|---|---|---|
| `planets` | [Deep Space One](https://somafm.com/deepspaceone/) | `https://ice2.somafm.com/deepspaceone-128-mp3` |
| `aquarium` | [Drone Zone](https://somafm.com/dronezone/) | `https://ice4.somafm.com/dronezone-128-aac` |
| `night-desk` | [Chillsynth](https://nightride.fm/) | `https://stream.nightride.fm/chillsynth.mp3` |
| `blueprint` | [Groove Salad](https://somafm.com/groovesalad/) | `https://ice6.somafm.com/groovesalad-128-mp3` |

## Navidrome

Works with Navidrome, and should with other servers that speak Subsonic 1.16.1. The songs of a playlist are played in another order each time, as MP3 with at most 192 kbit/s.

This server fetches the songs and passes them on, so the browser never sees the login or the address. Everybody who may see the map can hear the playlists that are listed, a wall screen too, and nothing else of the library. Make a user for this without administrator rights.

The address must lead to Navidrome itself. A login page in front of it, such as oauth2-proxy, does not let this server through.

## Speakers

Music Assistant 2.7 or later plays on the speakers it knows. Under *Sound* somebody who has logged in picks a radio or a playlist from its library, pauses, goes on to the next, and sets the volume. The map never does it by itself, because the whole house hears it. Wall screens cannot, and without a [login](access.md) in the app nobody can.

`token` is a long-lived token, made in the profile of a user in Music Assistant.

## On a wall screen

The form of a screen has *Music*. In an address it is `?music=theme`, `?music=app`, or `?music=` with what *What plays* has chosen. Most browsers want one touch before they allow sound: see [Kiosks](access.md#kiosks).
