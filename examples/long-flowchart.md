# The cloud whale’s lantern run

**A fictional example of automatic Mermaid pagination**

Once a year, the Paper Orchard grows seeds that glow in the dark. A cloud whale
carries the harvest to the Night Garden, where the seeds light the paths until
spring. Tonight the whale has a choice of three routes.

## How to follow the diagram

The Markdown contains **one Mermaid flowchart**. The PDF keeps the complete
route as an overview, then adds enlarged sections for reading at normal size.

1. On the overview, select **View details** to start at the orchard.
2. Follow the arrows. At a gold diamond, choose a branch.
3. When a line reaches the page edge, select its teal label. The matching
   label on the next page shows where the line continues.
4. Select **Overview** in any section to return to the complete route.

## Try one journey

Follow the path below, then go back and see how changing the sky affects the flight.

| Stage | What happens tonight | Path to follow |
| --- | --- | --- |
| 1. Paper Orchard | The seeds glow faintly. | Give them a little moonlight. |
| 2. Ribbon Dock | The parcel is fragile. | Line a basket with cloud wool. |
| 3. Lantern Strait | Fog hides the stars. | Follow the bell buoys. |
| 4. Night Garden | The garden gate is asleep. | Hum the waking song. |

## The complete route

Page 2 shows the whole journey. Pages 3–6 show one stop each. To try the
first page jump, select **A1** at the bottom of the orchard diagram on
page 3. It takes you to **A1** at the top of Ribbon Dock on page 4.

```mermaid
---
config:
  theme: base
  themeVariables:
    background: "#10283b"
    primaryColor: "#edf5fa"
    primaryTextColor: "#10283b"
    primaryBorderColor: "#a7c4d7"
    lineColor: "#b8e3ec"
    defaultLinkColor: "#b8e3ec"
    textColor: "#10283b"
    clusterBkg: "#18394e"
    clusterBorder: "#53778d"
    edgeLabelBackground: "#18394e"
    fontFamily: "Liberation Sans, Arial, sans-serif"
    fontSize: "18px"
  flowchart:
    nodeSpacing: 36
    rankSpacing: 38
    wrappingWidth: 268
    subGraphTitleMargin:
      top: 6
      bottom: 14
  themeCSS: |
    .nodeLabel, .edgeLabel, .cluster-label { font-family: "Liberation Sans", sans-serif !important; }
    .cluster-label span, .edgeLabel span { color: #ffffff !important; }
    .cluster-label text, .edgeLabel text { fill: #ffffff !important; }
    marker path { fill: #b8e3ec; stroke: #b8e3ec; }
---
flowchart TB
    classDef choice fill:#ffe1a0,stroke:#ffbf61,color:#413011,stroke-width:2px
    classDef stop fill:#a3edd8,stroke:#60c9b2,color:#103d39,stroke-width:2px

    subgraph orchard["1. Paper Orchard"]
        A1([The paper trees unfold]) --> A2[Gather the glowing seeds]
        A2 --> A3{How bright are they?}
        A3 -->|Faint| A4[Give them a little moonlight]
        A3 -->|Steady| A5[Wrap them in silver leaves]
        A3 -->|Dazzling| A6[Shade them with a fern]
        A4 --> A7[Seal the seeds in a parcel]
        A5 --> A7
        A6 --> A7
        A7 --> A8([Send the parcel to the dock])
    end

    subgraph dock["2. Ribbon Dock"]
        B1([The dock keeper signs for it]) --> B2[Read the ribbon on the seal]
        B2 --> B3{What does the ribbon say?}
        B3 -->|Fragile| B4[Line a basket with cloud wool]
        B3 -->|Heavy| B5[Choose a broad willow basket]
        B3 -->|Light| B6[Fold a little paper cradle]
        B4 --> B7[Fasten the load to the saddle]
        B5 --> B7
        B6 --> B7
        B7 --> B8([The cloud whale takes flight])
    end

    subgraph strait["3. Lantern Strait"]
        C1([The whale reaches the strait]) --> C2[Look up at the night sky]
        C2 --> C3{What fills the sky?}
        C3 -->|Stars| C4[Glide along the silver trail]
        C3 -->|Fog| C5[Follow the bell buoys]
        C3 -->|Rain| C6[Shelter under the rainbow]
        C4 --> C7[Find the garden lighthouse]
        C5 --> C7
        C6 --> C7
        C7 --> C8([Land beside the garden gate])
    end

    subgraph garden["4. Night Garden"]
        D1([The gardener greets the whale]) --> D2[Carry the parcel to the gate]
        D2 --> D3{How does the gate look?}
        D3 -->|Asleep| D4[Hum the waking song]
        D3 -->|Yawning| D5[Wait for the hinges to stretch]
        D3 -->|Awake| D6[Ask the gate to open]
        D4 --> D7[Plant one seed beside each path]
        D5 --> D7
        D6 --> D7
        D7 --> D8([The garden glows until spring])
    end

    A8 --> B1
    B8 --> C1
    C8 --> D1

    class A3,B3,C3,D3 choice
    class A1,A8,B1,B8,C1,C8,D1,D8 stop
```
