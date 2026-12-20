"""Where Stillspot's coverage work reaches, growing outwards from Sweden (Josef, 2026-12-20: "start from Sweden and
work your way outwards geographically"). Rings in rollout order, each a list of (country, bbox lon0, lat0, lon1, lat1).
RING says how far the current work goes: free rest areas are only added inside it, and verification runs take its
countries in this order. Widen RING once a ring's places are checked, never skip one."""
RINGS = [
    [('Sweden', 10.9, 55.2, 24.2, 69.1), ('Norway', 4.4, 57.9, 31.2, 71.3), ('Denmark', 8.0, 54.5, 15.2, 57.8), ('Finland', 20.5, 59.7, 31.6, 70.1)],
    [('Germany', 5.8, 47.2, 15.1, 55.1), ('Poland', 14.1, 49.0, 24.2, 54.9), ('Estonia', 21.7, 57.5, 28.3, 59.7), ('Latvia', 20.9, 55.6, 28.3, 58.1), ('Lithuania', 20.9, 53.9, 26.9, 56.5)],
    [('Netherlands', 3.3, 50.7, 7.3, 53.6), ('Belgium', 2.5, 49.5, 6.4, 51.6), ('Luxembourg', 5.7, 49.4, 6.6, 50.2), ('Czechia', 12.0, 48.5, 18.9, 51.1), ('Austria', 9.5, 46.3, 17.2, 49.1), ('Switzerland', 5.9, 45.8, 10.5, 47.9)],
    [('France', -5.2, 42.3, 8.3, 51.1), ('Italy', 6.6, 36.6, 18.6, 47.1), ('Slovenia', 13.3, 45.4, 16.7, 46.9), ('Slovakia', 16.8, 47.7, 22.6, 49.7), ('Hungary', 16.1, 45.7, 22.9, 48.6)],
    [('Spain', -9.4, 35.9, 4.4, 43.8), ('Portugal', -9.6, 36.9, -6.1, 42.2)],
]
RING = 1   # rings in reach now: 1 = the Nordics

def reached(lon, lat, ring=RING):
    """The first country in reach whose box holds the point, else ''. Boxes overlap at borders; the country is a hint only."""
    for r in RINGS[:ring]:
        for c, x0, y0, x1, y1 in r:
            if x0 <= lon <= x1 and y0 <= lat <= y1: return c
    return ''

def order(ring=RING):
    """Countries in reach, Sweden first, then outwards."""
    return [c for r in RINGS[:ring] for c, *_ in r]
