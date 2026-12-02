# Final Project Proposal – Map of Decolonization

Thomas Liu · Professor Bell · 23 October 2026

[Original proposal (PDF)](Proejct%20Plan.pdf) · [执行计划](ACTION_PLAN.md)

## Project Summary

For this final project, I will be building an interactive map, with a timeline positioned below it. Users can either press "play" or manually scrub through the timeline. This website aims to address two questions. First, how did decolonization change throughout history? Second, does political independence end colonial relations?

These two questions are answered in two acts, respectively. In Act I, I will show an interactive map of the “traditional” decolonization movement from 1763 to the present, as empires release sovereign states across the several waves of decolonization we covered in class (Kennedy). After the present day, a text box (or another visual form) will appear to ask, “Is it over?”, and the timeline will rewind to 1960 for Act II.

Act II then replays 1960 to today, recoloring the map by economic dependence on former colonial powers. Throughout this act, the map shows how economic dependence often continues after formal independence. Meanwhile, settler colonial states stay visibly marked across both acts, indicating that for Indigenous peoples, independence did not mean decolonization. In this way, the project will promote a broader understanding of decolonization.

## Project Outline

This website will mainly focus on six components.

### Introduction

- A brief introduction defining colonialism, postcolonialism, and decolonization. (Young)
- Providing a brief tutorial on how to use the website (playing the timeline, dragging it, and clicking events), and explaining that the color on the map shows formal sovereignty.

### Act I: Formal Independence

- Year: 1763 – Present
- Ten keyframe maps; in between each keyframe map, a diffuse animation will be applied. Each colonial power is represented by a specific color, while sovereign states are depicted in faded tones.
  - 1763: The end of the Seven Years' War, a starting point when Europe held most of the colonial states.
  - 1826: The first wave of decolonization, where most Spanish American colonies had reached independence.
  - 1914: The peak of colonial empires, with the complete partition of African colonies. This part serves as the transitional period for decolonization.
  - 1923: The second wave of decolonization. The Ottoman, Habsburg, and Russian empires collapsed. Meanwhile, the Middle East was recognized as a mandate of the League of Nations (a change of rulers).
  - 1945: The baseline prior to the third wave of decolonization.
  - 1950: Independence across South and Southeast Asia, including India, Pakistan, Myanmar, Ceylon, and Indonesia.
  - 1960: "Year of Africa," the historic turning point when 17 African nations gained independence from European colonial rule. This is also the year when the United Nations adopted Resolution 1514(United Nations General Assembly).
  - 1975: The dissolution of the Portuguese Empire.
  - 1991: The fourth wave, the collapse of the Soviet Union (Kennedy)
  - Present: The remaining Non-Self-Governing Territories (United Nations).
- Data: open GeoJSON world maps by year; backup: UChicago Library Map Collection, CShapes 2.0
- At the same time, a few glowing event markers will be added, which allow users to click and open a description card (~150 words each)

  - Current idea (14)
    1. US independence (1776–83)
    2. Haitian Revolution (1791–1804)
    3. Spanish American independence (1810–26)
    4. Berlin Conference (1884–85)
    5. League of Nations mandates (1919–23)
    6. Martinique becomes a French department (1946)(Césaire)
    7. Partition of India (1947)
    8. Algerian War (1954–62)(Fanon)
    9. Bandung Conference (1955)
    10. Ghana's independence (1957)
    11. UN Resolution 1514 (1960)(United Nations General Assembly)
    12. Guinea-Bissau's liberation war (1963–74)(Cabral)
    13. fall of the Portuguese empire (1974–75)
    14. Soviet dissolution (1991)(Kennedy)

### Act I Finale

- Textbox or another visual format displaying: “Is it over?”
- Transition back to 1960.

### Act II: Neocolonialism

- Year: 1960 – Present
- A brief introduction to neocolonialism
- Then, the map will be recolored based on a neocolonialism indicator:
  - Current idea is to use the share of each country’s exports going to its former colonizer.
  - This is based on Hirschman’s 1945 work, National Power and the Structure of Foreign Trade, which argues that when a country’s trade is concentrated on one major power, that power gains influence over it.
  - Data: CEPII TRADHIST (Fouquin and Hugot)

### Settler Colonialism

- This still an idea developing, across both acts, settler colonial states such as the United States, Canada, Australia, and New Zealand will be shaded and explained, demonstrating that for indigenous peoples, independence did not mean decolonization.
- This connects to course reading on settler colonialism (Wolfe; Tuck and Yang)

### AI USAGE

- In accordance with the University’s academic honesty policy, course syllabus, and as discussed with the instructor, AI will be used only to assist with the website’s frontend design and animations. All research, data processing, and written content will be done entirely by me. Also, any part that involves AI assistance will be cited and highlighted.

## Timeline

| Week number | Dates | Action |
|---|---|---|
| 5 | Oct 26 – Nov 1 | Collect basemap, fix keyframes, assign colonial-power colors |
| 6 | Nov 2 – 8 | Build the map and timeline prototype for Act I and Introduction. Ensure map functionable. |
| 7 | Nov 9 – 15 | Research and write event cards |
| 8 | Nov 16 – 22 | Act II: Trade-share data, recolored map, and assign settler colonialism texture and page |
| Break | Nov 23 – 29 | |
| 9 | Nov 30 – Dec 6 | Polish, test, review and submit |

## Checklist

Status cells were blank in the proposal.

- [ ] Two acts are complete:
  - Act I: formal independence of colonizes from 1763 to present.
  - Act II: recolored map from 1960 to present by trade dependency
- [ ] A timeline can press to play or drag. Ten key frames transition smoothly
- [ ] All event markers can be clicked and provide related description
- [ ] Act II indicator is calculated from CEPII TRADHIST data and explained through textbox or event card
- [ ] Settler colonial states are marked with relevant description
- [ ] Introduction and display allow first-time user to understand and use the website without intervention or support
- [ ] Every keyframe, event card and dataset are cited properly
- [ ] AI usage is clearly cited and showcased

## Citations

- Cabral, Amílcar. “National Liberation and Culture.” Unity and Struggle: Speeches and Writings, Monthly Review Press, 1979, pp. 138–54.
- Césaire, Aimé. Discourse on Colonialism. Translated by Joan Pinkham, Monthly Review Press, 2000.
- Fanon, Frantz. The Wretched of the Earth. Translated by Constance Farrington, Grove Press, 1963.
- Fouquin, Michel, and Jules Hugot. Two Centuries of Bilateral Trade and Gravity Data: 1827–2014. CEPII Working Paper no. 2016-14, CEPII, 2016.
- Hirschman, Albert O. National Power and the Structure of Foreign Trade. University of California Press, 1945.
- Kennedy, Dane. Decolonization: A Very Short Introduction. Oxford UP, 2016.
- Ourednik, André. historical basemaps. GitHub, github.com/aourednik/historical basemaps. Accessed 23 Oct. 2026.
- Schvitz, Guy, et al. “Mapping the International System, 1886–2019: The CShapes 2.0 Dataset.” Journal of Conflict Resolution, vol. 66, no. 1, 2022, pp. 144–61.
- Tuck, Eve, and K. Wayne Yang. “Decolonization Is Not a Metaphor.” Decolonization: Indigeneity, Education & Society, vol. 1, no. 1, 2012, pp. 1–40.
- United Nations. “Non-Self-Governing Territories.” The United Nations and Decolonization, www.un.org/dppa/decolonization/en/nsgt. Accessed 23 Oct. 2026.
- United Nations General Assembly. Declaration on the Granting of Independence to Colonial Countries and Peoples. Resolution 1514 (XV), 14 Dec. 1960.
- University of Chicago Library. Map Collection. University of Chicago Library. Accessed 23 Oct. 2026.
- Wolfe, Patrick. “Settler Colonialism and the Elimination of the Native.” Journal of Genocide Research, vol. 8, no. 4, 2006, pp. 387–409.
- Young, Robert J. C. Postcolonialism: A Very Short Introduction. 2nd ed., Oxford UP, 2020.
