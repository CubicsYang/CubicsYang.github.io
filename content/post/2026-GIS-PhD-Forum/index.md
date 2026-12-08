---
title: Excellent Presentation Award at the 12th National GIS PhD Forum
summary: Presenting “The Hidden 3D Cost of Urban Travel” at the 12th National GIS PhD Forum and receiving an Excellent Academic Presentation award.
date: 2026-12-08
authors:
  - admin
tags:
  - GIS PhD Forum
  - award
  - Nanjing
image:
  caption: 'Presenting at the 12th National GIS PhD Forum'

# Slide album rendered by the `slide-album` shortcode (layouts/_shortcodes/slide-album.html).
album:
  - file: slides/slide-02.jpg
    section: The idea
    page: 2
    title: Three parts of an urban trip
    caption: Every trip has an origin, a path and a destination. The total cost adds up the resistance met along the way.
  - file: slides/slide-03.jpg
    section: Road slope, the hidden cost along the path
    page: 3
    title: Slope as path resistance
    caption: Streets rise and fall, and every climb adds cost that a flat distance hides.
  - file: slides/slide-06.jpg
    section: Road slope, the hidden cost along the path
    page: 6
    title: Road slope is visible in street view
    caption: A side-facing view cut from a panorama shows the tilt of the curb directly.
  - file: slides/slide-09.jpg
    section: Road slope, the hidden cost along the path
    page: 9
    title: Mapping every street in San Francisco
    caption: From street view alone, Vision2Slope produces point slope, segment slope and segment relief for the whole city.
  - file: slides/slide-12.jpg
    section: Buildings, the hidden cost at both ends
    page: 13
    title: Origins and destinations leave the ground
    caption: Trips often start and end on upper floors, so the vertical part of the journey adds cost too.
  - file: slides/slide-15.jpg
    section: Buildings, the hidden cost at both ends
    page: 15
    title: Building heights, one footprint at a time
    caption: Heights estimated for millions of buildings, with an overall error of 4.68 m. The dataset is openly published.
  - file: slides/slide-16.jpg
    section: Buildings, the hidden cost at both ends
    page: 16
    title: The vertical cost in a 15-minute city
    caption: Living on the 25th floor and going to the 12th involves lifts and corridors that never appear on a map.
  - file: slides/slide-19.jpg
    section: Buildings, the hidden cost at both ends
    page: 19
    title: 2D vs. 3D accessibility
    caption: 11–17% of trips counted as reachable in 2D take longer than 15 minutes once vertical travel is included.
---

I gave a talk titled **“The Hidden 3D Cost of Urban Travel”** (城市出行的三维隐形成本) at the **12th National Doctoral Academic Forum on Geographic Information Science** (第十二届全国地理信息科学博士生学术论坛), held at Nanjing Normal University, in Session 11: GIS Spatio-temporal Modeling and Analysis.

The talk brought together my recent work on urban verticality. Once road slopes, stairs and elevators are counted, everyday trips in cities take more time and effort than flat, two-dimensional analyses suggest.

## Highlights from the talk

{{< slide-album >}}

The work behind these slides is published in [IJGIS](/publication/journal-article/2026-ijgis-yang/) (Vision2Slope), [Sustainable Cities and Society](/publication/journal-article/2024-scs/) (building heights) and [Cities](/publication/journal-article/2025-cities/) (the vertical 15-minute city). The Vision2Slope code is open source on [GitHub](https://github.com/CubicsYang/Vision2Slope).

I was honored to receive an **Excellent Academic Presentation** award at the forum. Many thanks to the organizers and to everyone who asked questions and shared their ideas.

{{< original-image src="group-photo.webp" alt="Group photo of Session 11 at the 12th National GIS PhD Forum" caption="Session 11: GIS Spatio-temporal Modeling and Analysis" >}}
