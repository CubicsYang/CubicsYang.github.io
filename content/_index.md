---
# Leave the homepage title empty to use the site title
title: ""
date: 2022-10-24
type: landing

sections:
  # Custom hero (layouts/_partials/hbx/blocks/bio-hero/block.html).
  # The biography text itself lives in `content/authors/admin/_index.md`.
  - block: bio-hero
    content:
      username: admin
      eyebrow: About me
      button:
        text: Download CV
        url: /uploads/resume.pdf
      directions:
        - name: 3D Urban Analytics
          icon: building-office-2
          text: Cities grow upward, yet most urban analysis stays flat. These works combine multi-source geospatial data and GeoAI to measure the three-dimensional form of cities and to understand how it shapes the way people live and move.
          papers:
            - label: Footprint-level building heights
              venue: SCS 2024
              page: publication/journal-article/2024-SCS
            - label: 'Vision2Slope: road slopes from street view'
              venue: IJGIS 2026
              page: publication/journal-article/2026-IJGIS-Yang
            - label: The vertical 15-minute city
              venue: Cities 2025
              page: publication/journal-article/2025-CITIES
        - name: Geomorphometry
          icon: globe-asia-australia
          text: The shape of the land records both natural processes and human activity. These works use digital elevation models to describe, classify and map landforms, from local landscapes to the whole globe.
          papers:
            - label: Anthropogenic landforms of the Loess Plateau
              venue: Geomorphology 2025
              page: publication/journal-article/2025-Geomor-Yang
            - label: A global relief typology at 1 arcsec
              venue: ESSD 2025
              page: publication/journal-article/2025-ESSD
    design:
      # `hero-terrain` mounts the animated terrain/city background (assets/js/hero-terrain.js)
      css_class: hero-terrain
      background:
        color: '#e6f2fc'
      spacing:
        padding: ['0', '0', '0', '0']
  # Education (same list as /experience/; edit `education:` in content/authors/admin/_index.md)
  - block: resume-experience
    id: education
    content:
      username: admin
    design:
      date_format: 'January 2006'
      spacing:
        padding: ['4rem', '0', '0', '0']
  - block: collection
    id: papers
    content:
      title: Selected Publications
      link:
        text: All publications
        url: /publications/
      filters:
        folders:
          - publication
        featured_only: true
    design:
      view: paper-card
      spacing:
        padding: ['4rem', '0', '2rem', '0']
  # Videos (layouts/_partials/hbx/blocks/videos/block.html).
  # Each item points to a video file inside a page bundle; add more items for a grid.
  - block: videos
    id: videos
    content:
      title: Videos
      items:
        - page: project/vision2slope
          file: vision2slope-overview.mp4
          poster: video-cover.jpg
          title: 'Vision2Slope'
          text: Estimating urban road slopes from street view imagery (IJGIS 2026).
          link: Project page →
        - page: publication/journal-article/2025-CITIES
          file: vertical-15min-city-overview.mp4
          poster: video-cover.jpg
          title: 'The vertical 15-minute city'
          text: Floor-level 15-minute accessibility in high-density cities (Cities 2025).
          link: Paper page →
    design:
      spacing:
        padding: ['2rem', '0', '2rem', '0']
  - block: collection
    id: news
    content:
      title: Recent News
      link:
        text: All news
        url: /post/
      count: 3
      filters:
        folders:
          - post
    design:
      view: news-list
      layout: side
      spacing:
        padding: ['2rem', '0', '2rem', '0']
  # Visitor map (layouts/_partials/hbx/blocks/visitor-map/block.html).
  # Sign up at https://clustrmaps.com (or https://mapmyvisitors.com), add this site's URL,
  # pick the map widget, and paste the generated <script ...></script> code into `embed`.
  - block: visitor-map
    id: visitors
    content:
      title: Visitors
      text: Where readers of this site come from (From Nov, 2026).
      embed: '<script type="text/javascript" id="mmvst_globe" src="//mapmyvisitors.com/globe.js?d=GnTVbmxSlaAu6IjzYYiLmUY6hMT4xBWseb46j9m2lYw"></script>'
    design:
      spacing:
        padding: ['2rem', '0', '4rem', '0']
---
