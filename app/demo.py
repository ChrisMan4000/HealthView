"""HealthView demo patient: a random, completely invented person with realistic files.

build(dest, seed=None) writes lab reports, doctor letters, invoices, a smart-scale CSV and an Apple Health export
into <dest> and returns {'name', 'sex', 'dob', 'root', 'weight_kg', 'weight_date'}. Everything is made up. The person is
random on every call unless a seed is given: the same seed gives the same person (on the same day).

How it stays varied: every demo patient gets an own town, an own small set of doctors and practices, an own health story
(which lab values leave their range, and when), an own mix of document types and own wording. Texts use {a|b|c} for
"pick one" and {#2-5} for "any number from 2 to 5"; see _fill().
Needs: reportlab (listed in requirements.txt). Pillow is optional (photos).
"""
from __future__ import annotations
from typing import Any, Callable
import datetime as dt
import math
import random
import re
import zipfile
from pathlib import Path

# ---------------------------------------------------------------- word pools (all invented combinations)
# first names by birth decade, so a 70-year-old is not called Leonie
FIRST_M = {1940: ['Klaus', 'Dieter', 'Horst', 'Manfred', 'Günter', 'Rolf', 'Helmut', 'Gerhard', 'Bernd', 'Wolfgang'],
           1960: ['Thomas', 'Andreas', 'Frank', 'Ralf', 'Uwe', 'Jörg', 'Stefan', 'Holger', 'Dirk', 'Matthias', 'Olaf', 'Armin', 'Jürgen', 'Norbert', 'Axel', 'Volker', 'Carsten', 'Detlef', 'Mehmet', 'Ingo'],
           1975: ['Markus', 'Sven', 'Torsten', 'Daniel', 'Jan', 'Marco', 'Björn', 'Tobias', 'Oliver', 'Emre', 'Henning', 'Tomasz', 'Kai', 'Lars', 'Nils', 'Sascha', 'Boris', 'Murat', 'Arne', 'Patrick'],
           1988: ['Lukas', 'Jonas', 'Felix', 'Moritz', 'Leon', 'Philipp', 'Niklas', 'Fabian', 'Can', 'Julian', 'Simon', 'Mateo']}
FIRST_F = {1940: ['Renate', 'Ingrid', 'Helga', 'Monika', 'Gisela', 'Brigitte', 'Ursula', 'Hannelore', 'Karin', 'Elke'],
           1960: ['Sabine', 'Petra', 'Martina', 'Birgit', 'Heike', 'Susanne', 'Andrea', 'Gabriele', 'Silke', 'Anke', 'Beate', 'Kerstin', 'Cornelia', 'Regina', 'Ulrike', 'Marion', 'Dagmar', 'Ines', 'Fatma', 'Barbara'],
           1975: ['Nicole', 'Katrin', 'Sandra', 'Tanja', 'Melanie', 'Daniela', 'Yvonne', 'Aylin', 'Simone', 'Maren', 'Agnieszka', 'Nadine', 'Britta', 'Claudia', 'Stefanie', 'Wiebke', 'Anja', 'Sonja', 'Derya', 'Katja'],
           1988: ['Laura', 'Lena', 'Sophie', 'Hannah', 'Jana', 'Lisa', 'Franziska', 'Miriam', 'Elif', 'Carolin', 'Johanna', 'Paula']}
LAST = ['Albrecht', 'Arslan', 'Bachmann', 'Behrens', 'Böhm', 'Brandt', 'Brenner', 'Busch', 'Dietrich', 'Ebert', 'Engel', 'Falk', 'Fiedler',
        'Franke', 'Geiger', 'Graf', 'Haas', 'Hagen', 'Hartwig', 'Heinrich', 'Henke', 'Hoppe', 'Jansen', 'Jung', 'Kaya', 'Keller',
        'Kern', 'Kowalski', 'Kraft', 'Krüger', 'Kuhn', 'Lange', 'Lenz', 'Lindner', 'Lorenz', 'Ludwig', 'Marquardt', 'Mertens', 'Nowak',
        'Oswald', 'Otto', 'Petersen', 'Pohl', 'Reuter', 'Richter', 'Ritter', 'Roth', 'Sander', 'Schilling', 'Schreiber', 'Seidel',
        'Sommer', 'Thiel', 'Ulrich', 'Vogel', 'Voigt', 'Wagner', 'Walter', 'Wendt', 'Winkler', 'Wolff', 'Yildiz', 'Ziegler', 'Zimmer',
        'Ahrens', 'Barth', 'Brinkmann', 'Celik', 'Dittrich', 'Ehlers', 'Förster', 'Gruber', 'Hansen', 'Horn', 'Ivanov', 'Kirsch', 'Kramer',
        'Lohmann', 'Martens', 'Nagel', 'Paulsen', 'Rasch', 'Scholz', 'Schuster', 'Siebert', 'Thomsen', 'Urban', 'Wegner', 'Wilke', 'Wirth']
DOC_LAST = ['Adler', 'Bergmann', 'Conrad', 'Dorn', 'Eichner', 'Feldmann', 'Gerlach', 'Hellwig', 'Imhoff', 'Jacobs', 'Kessler', 'Landgraf',
            'Michels', 'Nordmann', 'Osterloh', 'Pfeiffer', 'Quandt', 'Rademacher', 'Sievers', 'Tillmann', 'Uhlig', 'Vollmer',
            'Wiegand', 'Zander', 'Ansari', 'Demir', 'Horvath', 'Novak', 'Papadakis', 'Rossi']
TOWNS = ['Ahrenwalde', 'Birkenrode', 'Buchenbrück', 'Dornwalde', 'Eschenrode', 'Falkenbrück', 'Grünwalde', 'Hasselrode', 'Holderbrück',
         'Kieferngrund', 'Krähenwalde', 'Lerchenrode', 'Lindenbrück', 'Moorwalde', 'Nebelrode', 'Otterbrück', 'Rabenwalde',
         'Sonnenrode', 'Tannenbrück', 'Ulmenrode', 'Wiesenbrück', 'Wolfswalde']
STREETS = ['Ahornweg', 'Am Markt', 'Bahnhofstraße', 'Gartenstraße', 'Goethestraße', 'Hauptstraße', 'Kastanienallee', 'Lindenstraße',
           'Mühlenweg', 'Parkallee', 'Ringstraße', 'Schillerplatz', 'Schulstraße', 'Uferweg', 'Waldstraße']
PHARMACY = ['Adler', 'Bären', 'Birken', 'Brunnen', 'Engel', 'Hirsch', 'Kronen', 'Linden', 'Löwen', 'Markt', 'Park', 'Rosen',
            'Schwanen', 'Sonnen', 'Stern']

# specialty key -> (title of the doctor, word used in file names, names of the practice)
SPECIALTY = {
    'gp': ('Allgemeinmedizin', 'Hausarzt', ['Hausarztpraxis', 'Gemeinschaftspraxis', 'Praxis für Allgemeinmedizin']),
    'ortho': ('Orthopädie und Unfallchirurgie', 'Orthopaedie', ['Orthopädische Praxis', 'Orthopädie am Park', 'Gelenkzentrum']),
    'derma': ('Haut- und Geschlechtskrankheiten', 'Hautarzt', ['Hautarztpraxis', 'Dermatologie', 'Hautzentrum']),
    'eye': ('Augenheilkunde', 'Augenarzt', ['Augenarztpraxis', 'Augenzentrum']),
    'ent': ('Hals-Nasen-Ohren-Heilkunde', 'HNO', ['HNO-Praxis', 'HNO-Zentrum']),
    'neuro': ('Neurologie', 'Neurologie', ['Neurologische Praxis', 'Praxis für Neurologie']),
    'gastro': ('Innere Medizin und Gastroenterologie', 'Gastroenterologie', ['Gastroenterologische Praxis', 'Bauchzentrum']),
    'cardio': ('Innere Medizin und Kardiologie', 'Kardiologie', ['Kardiologische Praxis', 'Herzzentrum']),
    'endo': ('Innere Medizin und Endokrinologie', 'Endokrinologie', ['Hormonzentrum', 'Praxis für Endokrinologie']),
    'uro': ('Urologie', 'Urologie', ['Urologische Praxis', 'Urologie']),
    'lung': ('Innere Medizin und Pneumologie', 'Lungenarzt', ['Lungenarztpraxis', 'Pneumologische Praxis']),
    'radio': ('Radiologie', 'Radiologie', ['Radiologie', 'Radiologische Praxis', 'Diagnostikzentrum']),
    'lab': ('Laboratoriumsmedizin', 'Labor', ['Labor', 'Medizinisches Labor', 'Laborgemeinschaft']),
}

# Everyday conditions, (ICD, name, specialty, min age, max age, sex, findings, therapies). A broad pool of common, harmless
# things on purpose; each demo patient gets a random few that fit the age and sex.
DIAGNOSES: list[tuple[str, str, str, int, int, str, list[str], list[str]]] = [
    ('J06.9', 'Akute Infektion der oberen Atemwege', 'gp', 0, 99, '', ['Husten und Schnupfen seit {#2-6} Tagen, Temperatur {37,4|37,8|38,1|38,4} °C, Lunge frei.'], ['Schonung und viel trinken, krankgeschrieben für {#3-7} Tage.']),
    ('J20.9', 'Akute Bronchitis, nicht näher bezeichnet', 'lung', 0, 99, '', ['{Trockener|Produktiver} Husten seit {#1-3} Wochen, Giemen {basal rechts|beidseits|links}.'], ['Inhalation {zweimal|dreimal} täglich, Kontrolle in {#7-14} Tagen.']),
    ('J01.0', 'Akute Sinusitis maxillaris', 'ent', 0, 99, '', ['Druckschmerz über der {rechten|linken} Kieferhöhle, Schleimhaut geschwollen.'], ['Abschwellendes Nasenspray für {#5-7} Tage und Nasendusche.']),
    ('J03.9', 'Akute Tonsillitis, nicht näher bezeichnet', 'ent', 0, 55, '', ['Mandeln {gerötet|gerötet und belegt}, Schluckschmerz seit {#2-5} Tagen.'], ['Schmerzmittel bei Bedarf{, Antibiotikum für 7 Tage|}.']),
    ('J45.9', 'Asthma bronchiale, nicht näher bezeichnet', 'lung', 0, 70, '', ['Lungenfunktion: FEV1 {#78-94} % vom Soll, reversible Obstruktion.'], ['Inhalatives {Kombinationspräparat|Cortison} {morgens|morgens und abends}.']),
    ('H61.2', 'Zeruminalpfropf', 'ent', 0, 99, '', ['Gehörgang {rechts|links|beidseits} verlegt.'], ['Spülung in der Praxis, Hören danach wieder gut.']),
    ('H93.1', 'Tinnitus aurium', 'ent', 30, 99, '', ['Pfeifton {rechts|links|beidseits} seit {#2-9} Monaten, Hörtest altersgerecht.'], ['Beratung, {Entspannungsverfahren|Hörgerät zur Probe} empfohlen.']),
    ('S93.4', 'Verstauchung und Zerrung des oberen Sprunggelenkes', 'ortho', 0, 70, '', ['Umknicktrauma {rechts|links} beim {Joggen|Fußball|Wandern|Treppensteigen}, Schwellung am Außenknöchel.'], ['Schiene für {#2-6} Wochen, danach Koordinationstraining.']),
    ('S62.6', 'Fraktur eines sonstigen Fingers', 'ortho', 0, 99, '', ['Fraktur {Ringfinger|Kleinfinger|Zeigefinger} {rechts|links}, nicht verschoben.'], ['Ruhigstellung für {#3-5} Wochen, Röntgenkontrolle.']),
    ('M75.1', 'Läsionen der Rotatorenmanschette', 'ortho', 40, 99, '', ['Schmerz {rechte|linke} Schulter bei Überkopfarbeit, Kraft leicht gemindert.'], ['{#6-12}x Krankengymnastik, Infiltration bei Bedarf.']),
    ('M77.1', 'Epicondylitis radialis humeri', 'ortho', 30, 65, '', ['Druckschmerz am {rechten|linken} äußeren Ellenbogen seit {#3-12} Wochen.'], ['Dehnübungen und Ellenbogenspange.']),
    ('M17.1', 'Sonstige primäre Gonarthrose', 'ortho', 50, 99, '', ['{Rechtes|Linkes} Knie: Arthrose Grad {I|II|II-III}, Beugung bis {#110-130} Grad.'], ['Muskelaufbau, {Einlagen|Gewichtsabnahme|Hyaluron-Injektionen} besprochen.']),
    ('M19.0', 'Primäre Arthrose sonstiger Gelenke', 'ortho', 50, 99, '', ['Arthrose der {rechten|linken} {Daumengelenke|Fingerendgelenke}, Morgensteifigkeit {#10-25} Minuten.'], ['Handübungen und Wärme, Salbe bei Bedarf.']),
    ('M72.2', 'Fibromatose der Plantarfaszie', 'ortho', 30, 75, '', ['Fersenschmerz {rechts|links}, vor allem morgens, seit {#2-8} Monaten.'], ['Einlagen, Dehnung der Wade, {Stoßwelle|Kühlung}.']),
    ('M20.1', 'Hallux valgus (erworben)', 'ortho', 40, 99, 'f', ['Fehlstellung {rechts|links|beidseits}, Winkel {#18-32} Grad.'], ['Bequeme Schuhe und Nachtschiene, derzeit nicht operationsbedürftig.']),
    ('G56.0', 'Karpaltunnel-Syndrom', 'neuro', 35, 99, '', ['Nächtliches Kribbeln der {rechten|linken} Hand, Nervenleitung {leicht|mäßig} verzögert.'], ['Nachtschiene für {#6-10} Wochen, dann Kontrolle.']),
    ('G43.9', 'Migräne, nicht näher bezeichnet', 'neuro', 0, 60, '', ['{#2-6} Attacken im Monat, {mit|ohne} Aura, Lichtempfindlichkeit.'], ['Triptan bei Bedarf, Kopfschmerztagebuch, Ausdauersport.']),
    ('G44.2', 'Spannungskopfschmerz', 'neuro', 0, 99, '', ['Dumpfer Druck {beidseits|im Nacken} an {#4-12} Tagen im Monat.'], ['Bewegungspausen und Entspannung nach Jacobson.']),
    ('H81.1', 'Benigner paroxysmaler Schwindel', 'ent', 40, 99, '', ['Drehschwindel beim {Umdrehen im Bett|Aufstehen|Bücken}, Lagerungsprobe {rechts|links} positiv.'], ['Befreiungsmanöver durchgeführt, Übungen für zu Hause.']),
    ('N30.0', 'Akute Zystitis', 'uro', 0, 99, 'f', ['Brennen beim Wasserlassen seit {#1-4} Tagen, Streifentest positiv.'], ['Antibiotikum {einmalig|für 3 Tage}, viel trinken.']),
    ('N20.0', 'Nierenstein', 'uro', 30, 99, '', ['Stein im {rechten|linken} Nierenkelch, {#3-7} mm, nicht stauend.'], ['Trinkmenge über {2|2,5} Liter, Ultraschall in {#3-6} Monaten.']),
    ('L20.8', 'Sonstige atopische [endogene] Ekzeme', 'derma', 0, 60, '', ['Trockene, juckende Areale an {Ellenbeugen|Kniekehlen|Händen und Hals}.'], ['Rückfettende Pflege, Cortisonsalbe bei Schüben.']),
    ('L40.0', 'Psoriasis vulgaris', 'derma', 0, 99, '', ['Schuppende Plaques an {den Ellenbogen|den Knien|der Kopfhaut}, {#2-6} % der Körperfläche.'], ['{Vitamin-D-Salbe|Lichttherapie|Cortisonschaum} für {#6-12} Wochen.']),
    ('L23.9', 'Allergische Kontaktdermatitis', 'derma', 0, 99, '', ['Rötung und Bläschen an {den Händen|den Unterarmen|am Hals}, Epikutantest: {Nickel|Duftstoffe|Kolophonium} positiv.'], ['Auslöser meiden, Hautschutzcreme.']),
    ('L71.9', 'Rosazea, nicht näher bezeichnet', 'derma', 30, 80, '', ['Rötung an Wangen und Nase mit einzelnen Papeln.'], ['Metronidazol-Creme, Sonnenschutz LSF 50.']),
    ('D22.5', 'Melanozytennävus des Rumpfes', 'derma', 0, 99, '', ['{#14-46} Muttermale, eines am {Rücken|Bauch|Schulterblatt} mit {#4-7} mm, regelmäßig begrenzt.'], ['Fotodokumentation, Kontrolle in {12|24} Monaten.']),
    ('B35.1', 'Tinea unguium', 'derma', 35, 99, '', ['Verdickter Nagel der {rechten|linken} Großzehe, Pilzkultur positiv.'], ['Antimykotischer Nagellack für {#6-12} Monate.']),
    ('B02.9', 'Zoster ohne Komplikation', 'derma', 45, 99, '', ['Bläschen am {rechten|linken} Rippenbogen seit {#2-4} Tagen.'], ['Antivirale Tabletten für 7 Tage, Impfung später empfohlen.']),
    ('H52.1', 'Myopie', 'eye', 0, 99, '', ['Refraktion: R -{#1-4},{00|25|50|75} / L -{#1-4},{00|25|50|75} dpt.'], ['Neue Brille verordnet, Kontrolle in {#1-2} Jahren.']),
    ('H52.4', 'Presbyopie', 'eye', 44, 99, '', ['Nahzusatz +{1,25|1,50|1,75|2,00|2,25} dpt nötig.'], ['{Lesebrille|Gleitsichtbrille} verordnet.']),
    ('H04.1', 'Sonstige Affektionen der Tränendrüse', 'eye', 35, 99, '', ['Trockenes Auge {beidseits|rechts mehr als links}, Aufrisszeit {#4-8} Sekunden.'], ['Tränenersatz {dreimal|viermal} täglich, Bildschirmpausen.']),
    ('H25.1', 'Cataracta nuclearis senilis', 'eye', 60, 99, '', ['Linsentrübung {rechts|links|beidseits}, Visus {0,5|0,6|0,7|0,8}.'], ['Verlaufskontrolle, Operation bei Zunahme der Beschwerden.']),
    ('E04.1', 'Nichttoxischer solitärer Schilddrüsenknoten', 'endo', 30, 99, '', ['Knoten im {rechten|linken} Lappen, {#6-16} mm, TI-RADS {2|3}.'], ['Ultraschall in {6|12|18} Monaten.']),
    ('E06.3', 'Autoimmunthyreoiditis', 'endo', 25, 80, 'f', ['TPO-Antikörper erhöht, Schilddrüse klein und echoarm.'], ['L-Thyroxin {25|50|75|100} µg morgens nüchtern.']),
    ('E73.9', 'Laktoseintoleranz, nicht näher bezeichnet', 'gastro', 0, 70, '', ['H2-Atemtest: Anstieg um {#28-70} ppm, positiv.'], ['Laktosearme Kost, Enzymtabletten bei Bedarf.']),
    ('K80.2', 'Gallenblasenstein ohne Cholezystitis', 'gastro', 35, 99, '', ['{Ein Stein|Mehrere Steine} in der Gallenblase, größter {#5-18} mm.'], ['Derzeit beschwerdefrei, Vorstellung bei Koliken.']),
    ('K58.9', 'Reizdarmsyndrom', 'gastro', 0, 65, '', ['Wechselnder Stuhlgang und Blähungen seit {#4-14} Monaten.'], ['Ernährungsberatung{, Flohsamen|, Pfefferminzöl-Kapseln}.']),
    ('K57.3', 'Divertikulose des Dickdarmes', 'gastro', 50, 99, '', ['Einzelne Divertikel im {Sigma|absteigenden Kolon}, reizlos.'], ['Ballaststoffreiche Kost, Koloskopie in {5|10} Jahren.']),
    ('K64.0', 'Hämorrhoiden 1. Grades', 'gastro', 30, 99, '', ['Kleine Knoten bei {3 und 7|7 und 11} Uhr.'], ['Salbe für {#7-14} Tage, weicher Stuhl.']),
    ('A09.9', 'Gastroenteritis, nicht näher bezeichnet', 'gp', 0, 99, '', ['Durchfall und Übelkeit seit {#1-3} Tagen, Kreislauf stabil.'], ['Flüssigkeit, Elektrolyte und Schonkost.']),
    ('I83.9', 'Varizen der unteren Extremitäten', 'cardio', 35, 99, '', ['{Rechtes|Linkes} Bein: Krampfadern der {Vena saphena magna|Seitenäste}.'], ['Kompressionsstrümpfe Klasse {1|2}, viel gehen.']),
    ('I49.3', 'Ventrikuläre Extrasystolie', 'cardio', 25, 99, '', ['Langzeit-EKG: {#180-1900} Extraschläge in 24 Stunden, gutartig.'], ['Magnesium, weniger Koffein, Kontrolle in {6|12} Monaten.']),
    ('I95.1', 'Orthostatische Hypotonie', 'cardio', 0, 50, '', ['Blutdruckabfall um {#22-34} mmHg beim Aufstehen.'], ['Trinkmenge erhöhen, Wechselduschen.']),
    ('R42', 'Schwindel und Taumel', 'neuro', 30, 99, '', ['Schwankschwindel seit {#2-8} Wochen, neurologisch regelrecht.'], ['Gleichgewichtstraining, Kontrolle bei Zunahme.']),
    ('R53', 'Unwohlsein und Ermüdung', 'gp', 0, 99, '', ['Müdigkeit seit {#4-16} Wochen, Blutwerte veranlasst.'], ['Schlafhygiene und Bewegung besprochen.']),
    ('Z00.0', 'Allgemeine medizinische Untersuchung', 'gp', 35, 99, '', ['Check-up: Blutdruck {#112-136}/{#70-86} mmHg, Herz und Lunge regelrecht.'], ['Nächster Check-up in 3 Jahren.']),
]
LETTER_OPEN = ['vielen Dank für die freundliche Überweisung.', 'wir berichten über die ambulante Vorstellung.',
               '{who} stellte sich heute in unserer Sprechstunde vor.', 'über die Kontrolluntersuchung teilen wir Ihnen mit:',
               'nachfolgend der Bericht zur Untersuchung.']
LETTER_CLOSE = ['Mit freundlichen Grüßen', 'Mit freundlichen kollegialen Grüßen', 'Mit bestem Dank und freundlichen Grüßen', 'Freundliche Grüße']
LETTER_EXAM = ['Untersuchung', 'Klinisch', 'Status', 'Ergebnis']
LETTER_JUDGE = ['Beurteilung: {text}', 'Beurteilung: Die Beschwerden passen zu: {text}.', 'Diagnostische Beurteilung: {text}']
LETTER_THER = ['Therapie', 'Empfehlung', 'Procedere', 'Weiteres Vorgehen']

# Imaging studies: (file stem, title, technique, finding variants, assessment variants)
IMAGING: list[tuple[str, str, str, list[str], list[str]]] = [
    ('MRT_Lendenwirbelsaeule', 'MRT der Lendenwirbelsäule', 'T1- und T2-Wichtung, sagittal und axial', ['Flache Bandscheibenvorwölbung {L2/L3|L3/L4|L4/L5|L5/S1}, Spinalkanal normal weit.', 'Höhenminderung des Zwischenwirbelraums {L3/L4|L4/L5|L5/S1}.'], ['{Leichte|Mäßige} Protrusion, Nervenwurzeln frei.', 'Beginnende Arthrose der Wirbelgelenke.']),
    ('MRT_Halswirbelsaeule', 'MRT der Halswirbelsäule', 'T1- und T2-Wichtung in drei Ebenen', ['Streckhaltung, kleine Vorwölbung {C4/C5|C5/C6|C6/C7}.'], ['Protrusion {C4/C5|C5/C6|C6/C7} bei freiem Rückenmark.', 'Leichte Stenose des Neuroforamens {rechts|links}.']),
    ('MRT_Knie', 'MRT Kniegelenk {rechts|links}', 'Protonendichte-Wichtung in drei Ebenen', ['Innenmeniskus: Signalanhebung im Hinterhorn Grad {I|II}, Bänder intakt.', 'Kleiner Gelenkerguss, Knorpelschaden Grad {I|II}.'], ['Degenerativer Meniskusschaden.', 'Arthrose Grad {I|II} im {inneren|äußeren} Gelenkspalt.']),
    ('MRT_Schulter', 'MRT Schulter {rechts|links}', 'T2 fettgesättigt, schräg koronar', ['Supraspinatussehne verdickt, {kleiner Teilriss|Signalstörung} ansatznah.'], ['Arthrose im Schultereckgelenk Grad {I|II}.', 'Auffällige Reizung des Schleimbeutels.']),
    ('MRT_Kopf', 'MRT Schädel', 'T1, T2 und FLAIR', ['Hirngewebe altersgerecht, Nasennebenhöhlen {frei|mit Schleimhautschwellung links}.'], ['Altersentsprechende Aufnahme, beurteilt ohne Blutungszeichen.']),
    ('Roentgen_Schulter', 'Röntgen Schulter {rechts|links}', 'Aufnahme in zwei Ebenen', ['Gelenkspalt erhalten, {kleine Verkalkung|Weichteile ruhig}.'], ['Beginnende Arthrose, Grad {I|I-II}.', 'Kalkschulter, Beurteilung im Verlauf.']),
    ('Roentgen_Hand', 'Röntgen Hand {rechts|links}', 'Aufnahme in zwei Ebenen', ['Achsen regelrecht, Gelenkspalt am Daumen {gering|mäßig} verschmälert.'], ['Arthrose am Daumensattelgelenk.', 'Frische Fraktur ausgeschlossen.']),
    ('Roentgen_Thorax', 'Röntgen Thorax', 'Aufnahme p.a. und seitlich', ['Herz normal groß, Lunge gut belüftet.', 'Zwerchfell glatt, Rippen intakt.'], ['Altersgerechter Thorax, Beurteilung ohne Infiltrat.']),
    ('Roentgen_Fuss', 'Röntgen Fuß {rechts|links}', 'Aufnahme unter Belastung', ['{Fersensporn von 3 mm|Spreizfuß|Beginnender Hallux valgus}.'], ['Beginnende Arthrose im Großzehengrundgelenk.', 'Fehlstellung ohne Fraktur.']),
    ('Ultraschall_Oberbauch', 'Ultraschall Oberbauch', 'Sonographie im Liegen, nüchtern', ['Leber {homogen|leicht echoreich}, {#12-16} cm, Milz {#9-12} cm.', 'Nieren beidseits normal groß, {Zyste rechts 14 mm|Zyste links 9 mm|ohne Stau}.'], ['Beurteilung altersgerecht, Kontrolle in {12|24} Monaten.', 'Einfache Zyste, Beurteilung: gutartig.']),
    ('Sonographie_Schilddruese', 'Sonographie der Schilddrüse', 'Längs- und Querschnitt', ['Volumen {#9-22} ml, Knoten {rechts|links} {#5-15} mm.', 'Volumen {#8-18} ml, Gewebe gleichmäßig.'], ['Schilddrüsenknoten, TI-RADS {2|3}, Verlaufskontrolle.', 'Beurteilung: normal große Schilddrüse.']),
    ('Ultraschall_Halsgefaesse', 'Ultraschall der Halsschlagadern', 'Farbduplex beidseits', ['Wanddicke {0,6|0,7|0,8|0,9} mm, Fluss regelrecht.', 'Kleine Plaque {rechts|links}, {#1-2} mm.'], ['Stenose ausgeschlossen, Beurteilung: normal für das Alter.', 'Geringe Verkalkung, Stenose unter {20|30} %.']),
    ('CT_Thorax', 'CT Thorax', 'Spiral-CT {mit|ohne} Kontrastmittel', ['Rundherd im {rechten|linken} Unterlappen, {#3-5} mm.', 'Lunge gut belüftet, Lymphknoten normal groß.'], ['Beurteilung: wahrscheinlich gutartig, Kontrolle in 12 Monaten.']),
    ('CT_Nasennebenhoehlen', 'CT Nasennebenhöhlen', 'Niedrigdosis-CT in drei Ebenen', ['Schleimhautschwellung der {rechten|linken} Kieferhöhle, Septum nach {rechts|links} verbogen.'], ['Chronische Entzündung, Beurteilung durch HNO empfohlen.']),
]

# (name, product, months in which people usually get it, earliest year)
VACCINES = [('Tetanus / Diphtherie / Keuchhusten', 'Tdap-Kombinationsimpfstoff', range(1, 13), 2005), ('Masern-Mumps-Röteln', 'MMR-Lebendimpfstoff', range(1, 13), 2000),
            ('FSME (Zecken)', 'FSME-Totimpfstoff', range(2, 6), 2004), ('Influenza (Grippe)', 'Tetravalenter Grippeimpfstoff', range(10, 12), 2008),
            ('Influenza (Grippe)', 'Hochdosis-Grippeimpfstoff', range(10, 13), 2019), ('Corona / COVID-19', 'mRNA-Impfstoff', range(1, 13), 2021),
            ('Corona / COVID-19', 'Angepasster mRNA-Impfstoff', range(9, 13), 2022), ('Hepatitis A und B', 'Kombinationsimpfstoff', range(1, 8), 2000),
            ('Herpes Zoster (Gürtelrose)', 'Adjuvantierter Totimpfstoff', range(1, 13), 2019), ('Pneumokokken', 'Konjugatimpfstoff', range(9, 13), 2012),
            ('Typhus', 'Reiseimpfstoff', range(1, 8), 2005), ('Polio', 'Inaktivierter Polioimpfstoff', range(1, 13), 2001)]
VACC_AREA = ['{linker|rechter} Oberarm', 'Musculus deltoideus {links|rechts}']

INFECTION_ROWS = [('HIV-1/2-Antikörper', 'negativ'), ('HBs-Antigen (Hepatitis B)', 'negativ'),
                  ('HCV-Antikörper (Hepatitis C)', 'negativ'), ('TPHA (Syphilis)', 'negativ'),
                  ('Chlamydia trachomatis', 'negativ')]

# ---------------------------------------------------------------- lab markers
# group, name, unit, low, high, kind, decimals; a (male, female) pair where the range differs; optional ones are not in every record
MARKERS: list[tuple[str, str, str, Any, Any, str, int, bool]] = [
    ('Blutbild', 'Leukozyten', 'G/l', 4.0, 10.0, 'range', 1, False),
    ('Blutbild', 'Erythrozyten', 'T/l', (4.3, 3.9), (5.8, 5.3), 'range', 2, False),
    ('Blutbild', 'Hämoglobin', 'g/dl', (13.5, 12.0), (17.5, 15.5), 'range', 1, False),
    ('Blutbild', 'Hämatokrit', '%', (39, 35), (52, 46), 'range', 1, False),
    ('Blutbild', 'MCV', 'fl', 80, 98, 'range', 0, False),
    ('Blutbild', 'MCH', 'pg', 27, 34, 'range', 1, True),
    ('Blutbild', 'MCHC', 'g/dl', 32, 36, 'range', 1, True),
    ('Blutbild', 'RDW', '%', 11.5, 14.5, 'range', 1, True),
    ('Blutbild', 'Thrombozyten', 'G/l', 150, 400, 'range', 0, False),
    ('Differentialblutbild', 'Neutrophile', '%', 42, 75, 'range', 0, True),
    ('Differentialblutbild', 'Monozyten', '%', 2, 12, 'range', 1, True),
    ('Differentialblutbild', 'Eosinophile', '%', 0.2, 6, 'range', 1, True),
    ('Differentialblutbild', 'Basophile', '%', 0.1, 1.5, 'range', 1, True),
    ('Fettstoffwechsel', 'Cholesterin gesamt', 'mg/dl', None, 200, 'upper', 0, False),
    ('Fettstoffwechsel', 'LDL-Cholesterin', 'mg/dl', None, 116, 'upper', 0, False),
    ('Fettstoffwechsel', 'HDL-Cholesterin', 'mg/dl', 40, None, 'lower', 0, False),
    ('Fettstoffwechsel', 'Triglyceride', 'mg/dl', None, 150, 'upper', 0, False),
    ('Zuckerstoffwechsel', 'Glukose nüchtern', 'mg/dl', 70, 99, 'range', 0, False),
    ('Zuckerstoffwechsel', 'HbA1c', '%', 4.0, 5.6, 'range', 1, False),
    ('Nierenwerte', 'Kreatinin', 'mg/dl', (0.7, 0.5), (1.2, 0.9), 'range', 2, False),
    ('Nierenwerte', 'GFR (CKD-EPI)', 'ml/min', 90, None, 'lower', 0, False),
    ('Nierenwerte', 'Harnsäure', 'mg/dl', (3.4, 2.4), (7.0, 5.7), 'range', 1, False),
    ('Leberwerte', 'GPT (ALT)', 'U/l', None, (50, 35), 'upper', 0, False),
    ('Leberwerte', 'GOT (AST)', 'U/l', None, (50, 35), 'upper', 0, False),
    ('Leberwerte', 'Gamma-GT', 'U/l', None, (60, 40), 'upper', 0, False),
    ('Leberwerte', 'Alkalische Phosphatase', 'U/l', (40, 35), (130, 105), 'range', 0, True),
    ('Leberwerte', 'LDH', 'U/l', 120, 247, 'range', 0, True),
    ('Leberwerte', 'Bilirubin gesamt', 'mg/dl', None, 1.2, 'upper', 2, False),
    ('Leberwerte', 'Gesamteiweiß', 'g/dl', 6.4, 8.3, 'range', 1, True),
    ('Schilddrüse', 'TSH', 'mU/l', 0.4, 4.0, 'range', 2, False),
    ('Vitamine und Spurenelemente', 'Ferritin', 'ng/ml', (30, 15), (400, 150), 'range', 0, False),
    ('Vitamine und Spurenelemente', 'Eisen', 'µg/dl', 60, 170, 'range', 0, True),
    ('Vitamine und Spurenelemente', 'Vitamin D (25-OH)', 'ng/ml', 30, 100, 'range', 0, False),
    ('Vitamine und Spurenelemente', 'Vitamin B12', 'pg/ml', 200, 900, 'range', 0, False),
    ('Vitamine und Spurenelemente', 'Folsäure', 'ng/ml', 4, 20, 'range', 1, True),
]
PSA = ('Tumormarker', 'PSA', 'ng/ml', None, 4.0, 'upper', 2, False)

# Markers that may leave their range on purpose: name -> (directions, markers that move along).
# Vitamin D, ferritin, iron, B12 and triglycerides stay out (they are often abnormal in real people's files).
ISSUES = {
    'LDL-Cholesterin': ((1,), ()), 'HDL-Cholesterin': ((-1,), ()), 'Glukose nüchtern': ((1,), ('HbA1c',)), 'GFR (CKD-EPI)': ((-1,), ()),
    'Harnsäure': ((1,), ()), 'GPT (ALT)': ((1,), ()), 'Gamma-GT': ((1,), ()), 'Bilirubin gesamt': ((1,), ()), 'TSH': ((1, 1, -1), ()),
    'Hämoglobin': ((-1, -1, 1), ()), 'Leukozyten': ((1, 1, -1), ()), 'Thrombozyten': ((1, -1), ()), 'PSA': ((1,), ()),
}


# ---------------------------------------------------------------- small helpers
def _num(v: float, d: int) -> str:
    return ('%.*f' % (d, v)).replace('.', ',')


def _pick(x: Any, f: bool) -> Any:
    return x[1 if f else 0] if isinstance(x, tuple) else x


def _fill(rnd: random.Random, s: str) -> str:
    """'{a|b}' -> one of them, '{#2-5}' -> a whole number from 2 to 5."""
    def one(m: re.Match[str]) -> str:
        t = m.group(1)
        if t.startswith('#'):
            lo, hi = t[1:].split('-')
            return str(rnd.randint(int(lo), int(hi)))
        return rnd.choice(t.split('|'))
    return re.sub(r'\{([^{}]*)\}', one, s)


def _de(d: dt.date) -> str:
    return d.strftime('%d.%m.%Y')


class _World:
    """The demo patient's surroundings: one town, a fixed set of doctors and practices, the letterheads, the dates already used."""

    def __init__(self, rnd: random.Random, dest: Path, today: dt.date, name: str, female: bool, dob: dt.date) -> None:
        self.rnd, self.dest, self.today, self.female, self.dob, self.name = rnd, dest, today, female, dob, name
        self.town, self.town2 = rnd.sample(TOWNS, 2)
        self._names = rnd.sample([n for n in DOC_LAST if n not in name], len(DOC_LAST))
        self._doctors: dict[str, tuple[str, str]] = {}
        self._heads: dict[str, dict[str, Any]] = {}
        self._days: set[dt.date] = set()
        self._files: set[Path] = set()
        self.clinic = 'Klinikum ' + self.town2
        self.physio = 'Physiotherapie ' + self._names.pop()
        self.dentist = self._person('Dr. med. dent.')
        self.dental = 'Zahnarztpraxis ' + self.dentist.split()[-1]
        self.pharmacies = [p + '-Apotheke' for p in rnd.sample(PHARMACY, 2)]

    def _person(self, title: str) -> str:
        pool = FIRST_F if self.rnd.random() < .5 else FIRST_M
        return '%s %s %s' % (title, self.rnd.choice(pool[self.rnd.choice((1960, 1975))]), self._names.pop())

    def doctor(self, spec: str) -> tuple[str, str]:
        """(doctor, practice) for a specialty; the same patient always meets the same one."""
        if spec not in self._doctors:
            person = self._person('Prof. Dr. med.' if self.rnd.random() < .1 else 'Dr. med.')
            practice = '%s %s' % (self.rnd.choice(SPECIALTY[spec][2]), person.split()[-1] if self.rnd.random() < .5 else self.town)
            if spec not in ('gp', 'derma', 'eye', 'lab') and self.rnd.random() < .3:
                practice = self.clinic
            self._doctors[spec] = (person, practice)
        return self._doctors[spec]

    def day(self, newest: int, oldest: int, months: Any = None, min_year: int = 1990) -> dt.date:
        """A free working day between `newest` and `oldest` days ago (recent years are more likely), from age 18 on."""
        oldest = min(oldest, (self.today - self.dob).days - 18 * 366, (self.today - dt.date(min_year, 1, 1)).days)
        oldest = max(oldest, newest + 30)
        d = self.today
        for _ in range(400):
            d = self.today - dt.timedelta(days=newest + int((oldest - newest) * self.rnd.random() ** 1.35))
            if d.weekday() < 5 and d not in self._days and (months is None or d.month in months):
                break
        self._days.add(d)
        return d

    def who(self) -> str:
        """The patient line; offices write it in different ways."""
        born, sex = _de(self.dob), 'weiblich' if self.female else 'männlich'
        first, last = self.name.split(' ', 1)
        return self.rnd.choice(['Patient%s: %s, geb. %s, %s' % ('in' if self.female else '', self.name, born, sex),
                                '%s, %s, geb. %s' % (last, first, born), '%s %s, geb. am %s' % ('Frau' if self.female else 'Herr', self.name, born),
                                'Name: %s, Geburtsdatum: %s' % (self.name, born)])

    def path(self, folder: str, stem: str, day: dt.date, ext: str = '.pdf') -> Path:
        """<folder>/<stem and date>; some files start with the date, some end with it. Never the same name twice."""
        stem = '%s_%s' % ((stem, day.isoformat()) if self.rnd.random() < .6 else (day.isoformat(), stem))
        p, n = self.dest / folder / (stem + ext), 2
        while p in self._files:
            p, n = self.dest / folder / ('%s_%d%s' % (stem, n, ext)), n + 1
        self._files.add(p)
        p.parent.mkdir(parents=True, exist_ok=True)
        return p

    def head(self, inst: str) -> dict[str, Any]:
        """Letterhead of an institution: font, colour, alignment and address stay the same on all its papers."""
        if inst not in self._heads:
            r = self.rnd
            self._heads[inst] = {'font': r.choice(['Helvetica', 'Helvetica', 'Times-Roman']), 'align': r.choice([0, 0, 1, 2]),
                                 'color': r.choice(['#1f3a5f', '#2d6a4f', '#7a1f2b', '#444444', '#5b3f8c', '#0b7285', '#9c5a00']),
                                 'size': r.choice([15, 17, 19]),
                                 'addr': '%s %d, %s' % (r.choice(STREETS), r.randint(1, 118), self.town2 if self.town2 in inst else self.town)}
        return self._heads[inst]


def _pdf(w: _World, path: Path, inst: str, title: str, lines: list[str], rows: list[list[str]] | None = None) -> None:
    """One page with the letterhead of `inst`, a title, text lines ('' = gap) and, if given, a lab table after the text."""
    from reportlab.lib import colors
    from reportlab.lib.pagesizes import A4
    from reportlab.lib.styles import ParagraphStyle
    from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle
    h = w.head(inst)
    bold = 'Times-Bold' if h['font'] == 'Times-Roman' else h['font'] + '-Bold'
    esc = lambda s: s.replace('&', '&amp;').replace('<', '&lt;')  # noqa: E731
    body = ParagraphStyle('b', fontName=h['font'], fontSize=10, leading=14)
    story: list[Any] = [
        Paragraph(esc(inst), ParagraphStyle('h', fontName=bold, fontSize=h['size'], leading=h['size'] + 5, alignment=h['align'], textColor=h['color'])),
        Paragraph(esc(h['addr']), ParagraphStyle('a', parent=body, fontSize=8, alignment=h['align'], textColor='#666666')), Spacer(1, 14),
        Paragraph(esc(title), ParagraphStyle('t', fontName=bold, fontSize=13, leading=18, spaceAfter=6))]
    story += [Paragraph(esc(ln), body) if ln else Spacer(1, 8) for ln in lines]
    if rows:
        tb = Table(rows, hAlign='LEFT', repeatRows=1, colWidths=[175, 80, 80, 120])     # wide gaps: the scanner splits columns at 2+ spaces
        tb.setStyle(TableStyle([('GRID', (0, 0), (-1, -1), .3, colors.grey), ('FONTNAME', (0, 0), (-1, -1), h['font']), ('FONTSIZE', (0, 0), (-1, -1), 9),
                                ('TOPPADDING', (0, 0), (-1, -1), 2), ('BOTTOMPADDING', (0, 0), (-1, -1), 2),
                                ('BACKGROUND', (0, 0), (-1, 0), colors.HexColor(h['color'])), ('TEXTCOLOR', (0, 0), (-1, 0), colors.white)]))
        story += [Spacer(1, 10), tb]
    SimpleDocTemplate(str(path), pagesize=A4, title=title, author='HealthView demo', subject='Invented demo data, not a real person').build(story)


# ---------------------------------------------------------------- lab reports
def _issue_shape(rnd: random.Random, n: int) -> list[float]:
    """How strongly an issue marker is off at each visit, 0..1: getting worse, healed, up and down, one outlier or chronic."""
    kind = rnd.choice(['late', 'late', 'late', 'healed', 'wave', 'spike', 'chronic'])
    a = rnd.uniform(.25, .75)
    out = []
    for k in range(n):
        t = k / max(1, n - 1)
        if kind == 'late':
            v = (t - a) / (1 - a)
        elif kind == 'healed':
            v = 1 - t / a
        elif kind == 'wave':
            v = .5 + .7 * math.sin(a * 9 + t * 7)
        elif kind == 'spike':
            v = 1.0 if k == int(a * n) else 0.0
        else:
            v = rnd.uniform(.5, 1)
        out.append(min(1.0, max(0.0, v)))
    return out


def _lab_series(rnd: random.Random, female: bool, dob: dt.date, visits: list[dt.date]) -> tuple[list[Any], dict[str, list[float]]]:
    """-> (markers of this patient, {marker name: one value per visit}). Values that belong together are calculated from each
    other (total cholesterol, haematocrit, red cells, MCH, creatinine), so a report is believable as a whole."""
    age = (visits[-1] - dob).days / 365.25
    markers = [m for m in MARKERS if not m[7] or rnd.random() < .45]
    if not female and age >= 45:
        markers.append(PSA)
    n = len(visits)
    issues: dict[str, tuple[int, list[float], float]] = {}
    for nm in rnd.sample([k for k in ISSUES if k != 'PSA' or not female and age >= 50], rnd.randint(2, 5)):
        dirs, also = ISSUES[nm]
        issue = (rnd.choice(dirs), _issue_shape(rnd, n), rnd.uniform(.25, 1))
        for x in (nm,) + also:
            issues[x] = issue

    def series(name: str, unit_pos: float, spread: float, lo: float, hi: float, bad_low: float, bad_high: float) -> list[float]:
        # position 0..1 inside the range; slow personal drift + day-to-day noise; an issue pulls it out of the range
        side, shape, amount = issues.get(name, (0, [0.0] * n, 0.0))
        drift, x, out = rnd.gauss(0, .12), 0.0, []
        for k in range(n):
            x = .5 * x + rnd.gauss(0, spread)
            p = min(.94, max(.06, unit_pos + drift * k / n + x))
            if side:
                p = p * (1 - shape[k]) + ((1 + bad_high * (.2 + .8 * amount)) if side > 0 else -bad_low * (.2 + .8 * amount)) * shape[k]
            out.append(lo + (hi - lo) * p)
        return out

    v: dict[str, list[float]] = {}
    for _g, name, _u, lo, hi, kind, _d, _opt in markers:
        lo_, hi_ = _pick(lo, female), _pick(hi, female)
        if kind == 'upper':
            pos = rnd.uniform(.08, .45) if name == 'PSA' else rnd.uniform(.66, .88) if name == 'LDL-Cholesterin' else rnd.uniform(.35, .78)
            v[name] = series(name, pos, .06, 0, hi_, 0, .7)
        elif kind == 'lower':
            v[name] = series(name, rnd.uniform(.15, .75), .06, lo_, lo_ * 2, .25, 0)
        else:
            pos = rnd.uniform(.22, .5) if name in ('TSH', 'Eosinophile', 'Vitamin D (25-OH)', 'Ferritin') else rnd.uniform(.28, .72)
            v[name] = series(name, pos, .07, lo_, hi_, .16, {'HbA1c': .7, 'Hämoglobin': .25}.get(name, .5))
    for k, day in enumerate(visits):
        if 'Vitamin D (25-OH)' in v:             # lower after winter, higher after summer
            v['Vitamin D (25-OH)'][k] = max(30.5, v['Vitamin D (25-OH)'][k] - 9 * math.cos((day.month - 2.5) / 12 * 2 * math.pi))
        v['Cholesterin gesamt'][k] = v['LDL-Cholesterin'][k] + v['HDL-Cholesterin'][k] + v['Triglyceride'][k] / 5
        v['GOT (AST)'][k] = v['GPT (ALT)'][k] * rnd.uniform(.68, .95) + 2
        hb, mcv = v['Hämoglobin'][k], v['MCV'][k]
        mcv = v['MCV'][k] = 89 + (mcv - 89) * .6
        hct = v['Hämatokrit'][k] = hb * rnd.uniform(2.88, 3.02)
        rbc = v['Erythrozyten'][k] = hct * 10 / mcv
        if 'MCH' in v:
            v['MCH'][k] = hb * 10 / rbc
        if 'MCHC' in v:
            v['MCHC'][k] = hb * 100 / hct
        # kidney: filter rate for the age on that day, creatinine from the CKD-EPI 2021 formula
        years = (day - dob).days / 365.25
        top = 142 * .9938 ** years * (1.012 if female else 1)
        side, shape, amount = issues.get('GFR (CKD-EPI)', (0, [0.0] * n, 0.0))
        share = min(1.07, max(.92 if years < 60 else .8, rnd.gauss(1.0, .035))) * (1 - (.14 + .24 * amount) * shape[k] * abs(side))
        v['GFR (CKD-EPI)'][k] = top * share
        v['Kreatinin'][k] = (.7 if female else .9) * share ** (-1 / 1.2 if share < 1 else -1 / (.241 if female else .302))
    return markers, v


def _visit_days(w: _World) -> list[dt.date]:
    """Irregular lab visits: mostly yearly check-ups, some short-term controls; the last one is a few weeks old."""
    n = w.rnd.randint(11, 18)
    d = w.today - dt.timedelta(days=w.rnd.randint(12, 80))
    oldest = max(w.dob + dt.timedelta(days=18 * 366), w.today - dt.timedelta(days=19 * 365))
    room = max(40, (d - oldest).days // n)
    out: list[dt.date] = []
    for _ in range(n):
        while d.weekday() > 4 or d in out:
            d -= dt.timedelta(days=1)
        out.append(d)
        d -= dt.timedelta(days=int(w.rnd.choice([w.rnd.uniform(.18, .4), w.rnd.uniform(.7, 1.3), w.rnd.uniform(.9, 1.5)]) * room))
    w._days.update(out)
    return sorted(out)


def _labs(w: _World) -> None:
    rnd = w.rnd
    visits = _visit_days(w)
    markers, series = _lab_series(rnd, w.female, w.dob, visits)
    groups = list(dict.fromkeys(m[0] for m in markers))
    # the patient changed the lab at some point; each lab has its own name, file names and table style
    main = w.doctor('lab')
    labs = [{'name': main[1], 'doc': main[0]}, {'name': rnd.choice(['Laborzentrum ', 'Laborpraxis ']) + w.town2, 'doc': w._person('Dr. med.')}]
    for lab in labs:
        lab['stem'] = rnd.choice(['Laborbefund', 'Blutwerte_Labor', 'Laborbericht', 'Labor_Ergebnisse', 'Laborwerte'])
        lab['sections'] = rnd.random() < .5
        lab['title'] = rnd.choice(['Laborbefund', 'Endbefund', 'Laborbericht', 'Befundbericht Labor'])
        lab['taken'] = rnd.choice(['Probenentnahme', 'Entnahme', 'Abnahme'])
        lab['header'] = rnd.choice([['Untersuchung', 'Ergebnis', 'Einheit', 'Referenzbereich'], ['Analyse', 'Wert', 'Einheit', 'Normbereich'],
                                    ['Parameter', 'Resultat', 'Einheit', 'Referenz']])
    switch = rnd.randint(2, len(visits) - 2)
    screens = set(rnd.sample(range(len(visits)), rnd.randint(0, 2)))
    full = {len(visits) - 1} | set(rnd.sample(range(len(visits)), max(6, len(visits) // 2)))
    for vi, day in enumerate(visits):
        lab = labs[1 if vi < switch else 0]
        use = set(groups) if vi in full else {'Blutbild'} | set(rnd.sample(groups, rnd.randint(2, 4)))
        rows: list[list[str]] = [lab['header']]
        last = ''
        for group, name, unit, lo, hi, kind, dec, _opt in markers:
            if group not in use or rnd.random() < .05:
                continue
            lo_, hi_ = _pick(lo, w.female), _pick(hi, w.female)
            if name == 'GFR (CKD-EPI)' and (day - w.dob).days / 365.25 >= 60:
                lo_ = 60
            ref = ('%s - %s' % (_num(lo_, dec), _num(hi_, dec)) if kind == 'range' else '< ' + _num(hi_, dec) if kind == 'upper' else '> ' + _num(lo_, dec))
            if lab['sections'] and group != last:
                rows.append([group, '', '', ''])
                last = group
            rows.append([name, _num(series[name][vi], dec), unit, ref])
        if vi in screens:
            rows += [[nm, res, '', 'negativ'] for nm, res in rnd.sample(INFECTION_ROWS, rnd.randint(2, 5))]
        text = [w.who(), '%s: %s' % (lab['taken'], _de(day)), 'Auftragsnummer: %s%06d' % (rnd.choice('ABKLMX'), rnd.randint(1, 999999)),
                'Einsender: ' + w.doctor('gp')[0], 'Freigabe: ' + lab['doc']]
        _pdf(w, w.path('Labor', lab['stem'], day), lab['name'], lab['title'], text, rows)


# ---------------------------------------------------------------- doctor letters, imaging, invoices and other papers
def _letters(w: _World) -> None:
    rnd = w.rnd
    age = (w.today - w.dob).days // 365
    fit = [d for d in DIAGNOSES if d[3] <= age <= d[4] + 10 and d[5] in ('', 'f' if w.female else 'm')]
    for icd, text, spec, min_age, _max, _sex, finds, ther in rnd.sample(fit, min(len(fit), rnd.randint(6, 13))):
        day = w.day(15, min(15 * 365, max(200, (age - max(18, min_age)) * 365)))
        doc, inst = w.doctor(spec)
        # every doctor writes in an own style; a follow-up visit repeats the diagnosis some weeks later
        for nr in range(2 if rnd.random() < .25 else 1):
            when = day + dt.timedelta(days=nr * rnd.choice((21, 28, 42, 56, 91)))
            if when >= w.today:
                break
            sure = rnd.choice(['G', 'G', 'G', 'G', 'V'])
            judge = rnd.choice(LETTER_JUDGE).replace('{text}', text)
            body = [w.who(), 'Datum: ' + _de(when), '', rnd.choice(['Sehr geehrte Kolleginnen und Kollegen,', 'Sehr geehrte Damen und Herren,',
                    'Liebe Kollegin, lieber Kollege,']), rnd.choice(LETTER_OPEN).replace('{who}', 'die Patientin' if w.female else 'der Patient'), '', rnd.choice(['Diagnosen:', 'Diagnose:']), '%s %s | %s' % (icd, sure, text), '']
            if nr:
                body += [rnd.choice(['Verlauf: Beschwerden deutlich gebessert.', 'Verlauf: noch leichte Restbeschwerden.', 'Verlauf: stabil, Behandlung wird fortgesetzt.'])]
            else:
                body += ['%s: %s' % (rnd.choice(LETTER_EXAM), _fill(rnd, rnd.choice(finds))), judge]
            body += ['%s: %s' % (rnd.choice(LETTER_THER), _fill(rnd, rnd.choice(ther))), '', rnd.choice(LETTER_CLOSE), doc, 'Facharztpraxis für ' + SPECIALTY[spec][0]]
            stem = rnd.choice(['Arztbrief_%s', 'Brief_%s', '%s_Bericht', '%s_Kontrolle' if nr else '%s_Arztbrief']) % SPECIALTY[spec][1]
            _pdf(w, w.path('Arztbriefe', stem, when), inst, rnd.choice(['Arztbrief', 'Ambulanter Bericht', 'Kurzbrief', 'Bericht an den Hausarzt']), body)


def _imaging(w: _World) -> None:
    rnd = w.rnd
    for stem, title, tech, finds, judges in rnd.sample(IMAGING, rnd.randint(3, 7)):
        d = w.day(30, 11 * 365)
        doc, inst = w.doctor('radio')
        lines = [w.who(), 'Untersuchungsdatum: ' + _de(d), '', 'Technik: %s.' % _fill(rnd, tech)]
        lines += ['Befund: ' + _fill(rnd, f) for f in rnd.sample(finds, rnd.randint(1, len(finds)))]
        lines += ['Beurteilung: ' + re.sub(r'^Beurteilung:?\s*', '', _fill(rnd, rnd.choice(judges))), '', doc, 'Facharztpraxis für Radiologie']
        _pdf(w, w.path('Bildgebung', stem, d), inst, _fill(rnd, title), lines)


IMPF_KEYS = [('Tetanus', 'tdap'), ('Masern', 'mmr'), ('Influenza', 'flu'), ('Corona', 'covid'), ('Hepatitis', 'hepab'), ('Herpes', 'zoster'), ('Pneumo', 'pneumo')]


def _vaccines(w: _World) -> list[dict[str, Any]]:
    """Writes the vaccination PDFs and returns the same invented doses as an ImpfPass record for the IMPFUNGEN box."""
    rnd = w.rnd
    doses: dict[str, list[dict[str, str]]] = {}
    doc, inst = w.doctor('gp')
    age = (w.today - w.dob).days // 365
    pool = [v for v in VACCINES if 'Zoster' not in v[0] and 'Hochdosis' not in v[1] and 'Pneumo' not in v[0] or age >= 60]
    for vacc, product, months, year in rnd.sample(pool, min(len(pool), rnd.randint(3, 8))):
        d = w.day(20, 14 * 365, months, year)
        _pdf(w, w.path('Impfungen', 'Impfung_' + re.sub(r'\W.*', '', vacc), d), inst, rnd.choice(['Impfbescheinigung', 'Impfnachweis', 'Impfdokumentation']), [
            w.who(), 'Impfdatum: ' + _de(d), '', 'Impfung: ' + vacc, 'Impfstoff: ' + product,
            'Dosis: %s' % rnd.choice(['1. Dosis', '2. Dosis', '3. Dosis', 'Auffrischung']), 'Impfstelle: ' + _fill(rnd, rnd.choice(VACC_AREA)),
            'Chargennummer: %s%s%04d' % (rnd.choice('ABCDEFGH'), rnd.choice('KLMNPRT'), rnd.randint(1, 9999)), '', doc])
        key = next((k for t, k in IMPF_KEYS if vacc.startswith(t)), None)
        if key:
            doses.setdefault(key, []).append({'date': d.isoformat(), 'vaccine': product})
    return [{'key': k, 'doses': v} for k, v in doses.items()]


def _invoices(w: _World) -> None:
    rnd = w.rnd
    gp, derma, eye = w.doctor('gp')[1], w.doctor('derma')[1], w.doctor('eye')[1]
    a, b = w.pharmacies
    # (institution, [(item, quantities, lowest price, highest price)], how often it is picked)
    offers: list[tuple[str, list[tuple[str, tuple[int, ...], float, float]], int]] = [
        (w.physio, [('Manuelle Therapie', (6, 10), 24, 36), ('Krankengymnastik am Gerät', (6, 12), 38, 49), ('Fango-Packung', (3, 6), 12, 18), ('Klassische Massage', (4, 6), 19, 29)], 3),
        (a, [('Zuzahlung Rezept', (1, 2), 5, 10), ('Schmerzgel 100 g', (1,), 7, 14), ('Nasenspray', (1, 2), 3, 7), ('Magnesium 400 mg', (1,), 8, 17), ('Blutdruckmessgerät', (1,), 29, 69)], 3),
        (b, [('Zuzahlung Rezept', (1, 3), 5, 10), ('Augentropfen', (1, 2), 8, 19), ('Verbandmaterial', (1,), 6, 22), ('Sonnencreme LSF 50', (1,), 12, 24)], 2),
        (w.dental, [('Professionelle Zahnreinigung', (1,), 79, 138), ('Kompositfüllung', (1, 2), 48, 125), ('Aufbissschiene', (1,), 240, 420), ('Keramikkrone Eigenanteil', (1,), 380, 790)], 3),
        (gp, [('Reiseberatung, Arzt-Gespräch', (1,), 18, 42), ('Ärztliches Attest', (1,), 8, 25), ('Ultraschall als Selbstzahlerleistung', (1,), 35, 65)], 2),
        (derma, [('Hautkrebsvorsorge mit Auflichtmikroskop, Arzt', (1,), 32, 78), ('Entfernung Fibrom', (1, 3), 25, 60)], 1),
        (eye, [('Augeninnendruckmessung, Arzt', (1,), 18, 32), ('OCT beider Augen', (1,), 75, 130)], 1),
        (w.clinic, [('Zuzahlung Krankenhaus pro Tag', (2, 3, 5), 10, 10), ('Wahlleistung Einbettzimmer', (1, 3), 92, 168)], 1),
    ]
    for inst, items, _w in rnd.choices(offers, [o[2] for o in offers], k=rnd.randint(7, 15)):
        d = w.day(8, 9 * 365)
        total, lines = 0.0, []
        for what, qty, p0, p1 in rnd.sample(items, rnd.choice([1, 1, 2, min(3, len(items))])):
            q = rnd.choice(qty)
            price = round(rnd.uniform(p0, p1), 2) if rnd.random() < .7 else math.floor(rnd.uniform(p0, p1)) + rnd.choice((0, .5, .9, .95))
            total += round(q * price, 2)
            lines.append('%dx %s à %s €' % (q, what, _num(price, 2)))
        nr = rnd.choice(['%d-%04d' % (d.year, rnd.randint(1, 9999)), 'R%06d' % rnd.randint(1000, 999999), '%05d/%s' % (rnd.randint(1, 99999), rnd.choice('ABCD'))])
        _pdf(w, w.path('Rechnungen', 'Rechnung_' + re.sub(r'\W+', '', inst.split()[-1]), d), inst, 'Rechnung', [
            'Rechnung Nr. ' + nr, 'Datum: ' + _de(d), w.who(), ''] + lines + [
            '', '%s: %s €' % (rnd.choice(['Gesamtbetrag', 'Rechnungsbetrag', 'Endbetrag']), _num(total, 2)),
            rnd.choice(['Zahlbar innerhalb von 14 Tagen.', 'Zahlbar innerhalb von 30 Tagen.', 'Betrag dankend erhalten.', 'Bitte überweisen Sie ohne Abzug.'])])


def _dental(w: _World) -> None:
    rnd = w.rnd
    kinds = [('Zahnarzt_Kontrolle', 'Kontrolluntersuchung', ['PSI-Werte: ' + ' / '.join('{0|1|1|2|2|3}' for _ in range(6)), 'Beurteilung: {Leichte Zahnfleischentzündung im Seitenzahnbereich|Gute Mundhygiene, etwas Zahnstein|Freiliegende Zahnhälse, Reizung auffällig}.', 'Nächste Kontrolle in {6|6|9|12} Monaten.']),
             ('Zahnarzt_Fuellung', 'Behandlungsbericht Füllung', ['Zahn {1|2|3|4}{4|5|6|7}: Karies, Füllung {zweiflächig|dreiflächig} in Komposit.', 'Betäubung gut vertragen.']),
             ('Zahnreinigung', 'Professionelle Zahnreinigung', ['Beläge und Zahnstein entfernt, Politur und Fluoridierung.', 'Blutungsindex: {#8-31} %.']),
             ('Zahnarzt_Krone', 'Behandlungsbericht Krone', ['Zahn {1|2|3|4}{6|7}: Krone aus {Vollkeramik|Zirkon} eingesetzt.', 'Biss kontrolliert, Kontrolle in {#2-4} Wochen.']),
             ('Zahnarzt_Schiene', 'Schienentherapie', ['Abrieb durch nächtliches Knirschen, Aufbissschiene für den {Oberkiefer|Unterkiefer}.', 'Kiefergelenk {rechts|links} mit leichtem Knacken.'])]
    for _ in range(rnd.randint(2, 6)):
        stem, title, lines = rnd.choices(kinds, (5, 3, 3, 1, 1))[0]
        d = w.day(20, 9 * 365)
        _pdf(w, w.path('Zahnarzt', stem, d), w.dental, title, [w.who(), 'Datum: ' + _de(d), ''] + [_fill(rnd, x) for x in lines] + ['', w.dentist])


def _single_papers(w: _World) -> None:
    """One-off papers. Each patient gets only some of them, so the record mix differs from demo to demo."""
    rnd = w.rnd
    gp, gp_inst = w.doctor('gp')
    age = (w.today - w.dob).days // 365

    def paper(folder: str, stem: str, inst: str, title: str, label: str, oldest: int, lines: list[str], sign: str = '', person: bool = True) -> None:
        d = w.day(15, oldest)
        _pdf(w, w.path(folder, stem, d), inst, title, ([w.who()] if person else []) + ['%s: %s' % (label, _de(d)), ''] + [_fill(rnd, x) for x in lines] + (['', sign] if sign else []))

    def sleep() -> None:
        ahi = rnd.choice((rnd.randint(1, 4), rnd.randint(6, 14), rnd.randint(16, 27)))
        verdict = ('Beurteilung: Normaler Schlaf, Schnarchen in Rückenlage.' if ahi < 5 else 'Beurteilung: %s obstruktive Schlafapnoe, %s.' % (
            'Leichte' if ahi < 15 else 'Mittelgradige', rnd.choice(['Seitenlage und Gewichtsabnahme empfohlen', 'Unterkieferschiene besprochen', 'Kontrolle in 6 Monaten'])))
        paper('Schlaf', 'Schlafmessung', 'Schlafzentrum ' + w.town2, 'Bericht der Schlafmessung', 'Messnacht', 7 * 365, [
            'Schlafdauer: {#5-7} h {#5-55} min, Schlafeffizienz {#74-94} %.', 'Apnoe-Hypopnoe-Index (AHI): %d/h' % ahi,
            'Mittlere Sauerstoffsättigung: {#92-97} %', verdict], w._person('Dr. med.'))

    def physio() -> None:
        paper('Therapie', 'Physiotherapie_Bericht', w.physio, 'Therapiebericht', 'Datum', 6 * 365, [
            'Verordnung: {6|10|12}x {Manuelle Therapie|Krankengymnastik|Lymphdrainage}, {Nacken|Schulter rechts|Schulter links|Hüfte|Knie rechts|Knie links|Lendenwirbelsäule}.',
            'Verlauf: Schmerz von {#5-8} auf {#1-3} (Skala 0 bis 10).', 'Beurteilung: {Beweglichkeit deutlich gebessert|Kraft fast seitengleich|Haltung stabiler}, Übungsprogramm für zu Hause.'])

    def rehab() -> None:
        paper('Therapie', 'Reha_Abschluss', 'Rehazentrum ' + w.town2, 'Abschlussbericht ambulante Reha', 'Datum', 8 * 365, [
            '{#12-20} Behandlungstage, Schwerpunkt {Rücken|Knie|Schulter|Ausdauer}.', 'Gehstrecke in 6 Minuten: {#410-640} m.',
            'Beurteilung: {Arbeitsfähig entlassen|Stufenweise Wiedereingliederung empfohlen}.'], w._person('Dr. med.'))

    def care() -> None:
        paper('Pflege', 'Pflege_Beratung', 'Pflegedienst ' + w.town, 'Beratungsbesuch', 'Datum', 5 * 365, [
            'Beratung {zur Pflege eines Angehörigen|zur Sturzvorbeugung|zu Hilfsmitteln im Bad}.', '{Haltegriffe und Duschsitz|Hausnotruf|Rutschfeste Matten} empfohlen.'])

    def licence() -> None:
        paper('Dokumente', 'Bescheinigung_' + rnd.choice(['Fahrerlaubnis', 'Sporttauglichkeit', 'Reise']), gp_inst, 'Ärztliche Bescheinigung', 'Datum', 10 * 365, [
            'Die untersuchte Person ist gesundheitlich geeignet.', 'Ruhepuls {#54-76}, Blutdruck {#112-138}/{#68-87} mmHg.'], gp)

    def sick_note() -> None:
        paper('Dokumente', 'Bescheinigung_Arbeitsunfaehigkeit', gp_inst, 'Arbeitsunfähigkeitsbescheinigung', 'Datum', 5 * 365, [
            '{Erstbescheinigung|Folgebescheinigung} für {#3-14} Tage.', 'Ausfertigung zur Vorlage beim Arbeitgeber.'], gp)

    def living_will() -> None:
        paper('Dokumente', rnd.choice(['Patientenverfügung', 'Vorsorgevollmacht']), 'Persönliche Vorsorge', 'Vorsorgedokument', 'Datum', 6 * 365, [
            'Vertrauensperson: {Ehepartner|Schwester|Bruder|Tochter|Sohn}.', 'Original liegt {zu Hause im Ordner|bei der Hausarztpraxis|beim Notar}.'])

    def leaflet() -> None:
        stem, title, lines = rnd.choice([
            ('Ratgeber_Pollenflug', 'Ratgeber Pollenflugkalender', ['Hasel und Erle: Februar bis April.', 'Birke: April bis Mai.', 'Gräser: Mai bis August.', 'Beifuß: Juli bis September.']),
            ('Ratgeber_Ernaehrung', 'Ratgeber Mittelmeerküche', ['Viel Gemüse, Hülsenfrüchte und Olivenöl.', 'Zweimal pro Woche Fisch.', 'Nüsse als Zwischenmahlzeit.']),
            ('Flyer_Darmkrebsvorsorge', 'Flyer Darmkrebsvorsorge', ['Ab 50 Jahren zahlt die Krankenkasse die Darmspiegelung.', 'Alternativ: Stuhlprobe alle zwei Jahre.']),
            ('Tipps_Bildschirmarbeit', 'Tipps für die Bildschirmarbeit', ['Alle 30 Minuten kurz aufstehen.', 'Bildschirm eine Armlänge entfernt.', 'Nacken und Schultern lockern.']),
            ('Ratgeber_Blutdruck', 'Ratgeber Blutdruck messen', ['Fünf Minuten sitzen, dann messen.', 'Immer am gleichen Arm.', 'Werte notieren und mitbringen.']),
            ('Tipps_besser_einnicken', 'Tipps für ruhige Nächte', ['Feste Zeiten, auch am Wochenende.', 'Kühler, dunkler Raum.', 'Abends wenig Koffein.'])])
        paper('Info', stem, rnd.choice(['Gesundheitsamt ' + w.town, gp_inst]), title, 'Stand', 5 * 365, lines, person=False)

    def prescription() -> None:
        paper('Rezepte', 'Rezept', gp_inst, 'Rezept', 'Datum', 4 * 365, ['Rp. ' + rnd.choice([
            'Ibuprofen {400|600} mg, N{1|2}, bei Bedarf bis 3x täglich.', 'Pantoprazol {20|40} mg, N2, 1-0-0 für {#2-6} Wochen.', 'Amoxicillin 1000 mg, N1, 1-0-1 für 7 Tage.',
            'Cetirizin 10 mg, N{1|2}, 0-0-1.', 'Salbutamol Dosieraerosol, N1, 2 Hübe bei Bedarf.', 'Hydrocortison-Creme {0,5|1} %, 30 g, 1-0-1.',
            'Krankengymnastik, {6|10} Einheiten.', 'Metamizol Tropfen, N1, 20 Tropfen bei Bedarf.', 'L-Thyroxin {50|75} µg, N3, 1-0-0 nüchtern.'])], gp)

    def ecg() -> None:
        doc, inst = w.doctor('cardio')
        d = w.day(15, 8 * 365)
        rows = [['Messwert', 'Ergebnis', 'Einheit', 'Referenzbereich'], ['PQ', str(rnd.randint(132, 194)), 'ms', '120 - 200'], ['QRS', str(rnd.randint(78, 112)), 'ms', '60 - 120'],
                ['QT', str(rnd.randint(360, 420)), 'ms', '320 - 440'], ['QTc', str(rnd.randint(388, 438)), 'ms', '340 - 450']]
        _pdf(w, w.path('Kardiologie', 'EKG_Ruhe', d), inst, 'Ruhe-EKG', [w.who(), 'Datum: ' + _de(d), doc, _fill(rnd, 'Sinusrhythmus, Lagetyp {Indifferenztyp|Linkstyp|Steiltyp}, Frequenz {#54-82}.')], rows)

    def allergy() -> None:
        doc, inst = w.doctor('derma')
        paper('Allergie', 'Allergietest_Prick', inst, 'Pricktest', 'Datum', 9 * 365, [
            '{Birke|Hasel|Erle}: Quaddel {#3-7} mm, positiv.', '{Gräsermischung|Roggen|Beifuß}: {#0-5} mm.', '{Hausstaubmilbe|Katze|Hund}: {#0-6} mm.', 'Schimmelpilze: 0 mm.'], doc)

    def genetics() -> None:
        variant, zyg = rnd.choice([('H63D', 'heterozygot'), ('H63D', 'heterozygot'), ('C282Y', 'heterozygot'), ('S65C', 'heterozygot'), ('H63D', 'homozygot')])
        paper('Labor', 'Genetik_HFE', 'Institut für Humangenetik ' + w.town2, 'Molekulargenetischer Bericht', 'Eingang', 10 * 365, [
            'Untersuchung: HFE-Gen (Hämochromatose).', 'Ergebnis: Variante %s %s nachgewiesen.' % (variant, zyg),
            'Beurteilung: Anlageträger, klinisch meist ohne Bedeutung.'], w._person('Dr. rer. nat.'))

    def colonoscopy() -> None:
        doc, inst = w.doctor('gastro')
        paper('Vorsorge', 'Koloskopie_Vorsorge', inst, 'Vorsorge-Koloskopie', 'Datum', max(60, min(10, age - 50) * 365), [
            'Spiegelung bis zum Zökum, Sicht {sehr gut|gut}.', 'Beurteilung: {Ein Polyp von 4 mm im Sigma entfernt|Schleimhaut reizlos|Zwei kleine Polypen entfernt, gutartig}.',
            'Nächste Spiegelung in {3|5|10} Jahren.'], doc)

    def diary() -> None:
        d = w.day(10, 3 * 365)
        topic, words = rnd.choice([('Kopfschmerz-Tagebuch', ['Druck im Nacken', 'nach langem Arbeitstag', 'Wetterwechsel', 'nach 1 Tablette besser']),
                                   ('Blutdruck-Notizen', ['Sitzen, morgens', 'nach dem Kaffee', 'abends', 'nach Spaziergang']),
                                   ('Laufplan', ['locker', 'Intervalle', 'mit Freunden', 'müde Beine'])])
        lines = ['%s, begonnen am %s' % (topic, _de(d)), '']
        for k in range(rnd.randint(6, 14)):
            x = {'K': 'Stärke %d/10' % rnd.randint(1, 8), 'B': '%d/%d, Puls %d' % (rnd.randint(112, 141), rnd.randint(69, 90), rnd.randint(55, 81)),
                 'L': '%d,%d km' % (rnd.randint(3, 11), rnd.randint(0, 9))}[topic[0]]
            lines.append('Tag %d: %s, %s' % (k * rnd.randint(1, 2) + 1, x, rnd.choice(words)))
        w.path('Notizen', topic, d, '.txt').write_text('\n'.join(lines) + '\n', encoding='utf-8')

    # (paper, chance, most copies)
    menu: list[tuple[Callable[[], None], float, int]] = [
        (sleep, .4, 1), (physio, .7, 3), (rehab, .2, 1), (care, .3 if age >= 50 else .08, 1), (licence, .45, 2), (sick_note, .6 if age < 66 else 0, 3), (living_will, .5 if age >= 50 else .12, 1),
        (leaflet, .7, 2), (prescription, .9, 5), (ecg, .55, 2), (allergy, .35, 1), (genetics, .25, 1), (colonoscopy, .7 if age >= 52 else 0, 1), (diary, .6, 2)]
    for make, chance, most in menu:
        if rnd.random() < chance:
            for _ in range(rnd.randint(1, most)):
                make()


def _photos(w: _World, n: int) -> None:
    """Invented 'phone photos' (skin close-ups and blurry snapshots, all drawn). Skipped if Pillow is missing."""
    try:
        from PIL import Image, ImageDraw, ImageFilter
    except ImportError:
        return
    rnd = w.rnd
    for _ in range(n):
        skin = rnd.random() < .6
        size = rnd.choice([(640, 480), (480, 640), (720, 540), (600, 600)])
        tone = rnd.choice([(232, 190, 165), (214, 168, 138), (188, 138, 106), (146, 100, 74)]) if skin else (rnd.randint(40, 190), rnd.randint(40, 190), rnd.randint(40, 190))
        img = Image.new('RGB', size, tone)
        dr = ImageDraw.Draw(img)
        for _b in range(rnd.randint(10, 26)):
            x, y, r = rnd.randint(0, size[0]), rnd.randint(0, size[1]), rnd.randint(20, 150)
            k = rnd.randint(-14, 14) if skin else rnd.randint(-70, 70)
            dr.ellipse([x - r, y - r, x + r, y + r], fill=tuple(min(255, max(0, c + k + (0 if skin else rnd.randint(-30, 30)))) for c in tone))
        img = img.filter(ImageFilter.GaussianBlur(rnd.randint(8, 22)))
        if skin:                                # a mole, a red patch or a bruise
            spot, soft = rnd.choice([((96, 60, 44), 1), ((196, 92, 84), 7), ((112, 84, 128), 11)])
            mask = Image.new('L', size, 0)
            x, y = rnd.randint(size[0] // 3, size[0] * 2 // 3), rnd.randint(size[1] // 3, size[1] * 2 // 3)
            a, b = rnd.randint(14, 60), rnd.randint(14, 60)
            ImageDraw.Draw(mask).ellipse([x - a, y - b, x + a, y + b], fill=rnd.randint(150, 230))
            img.paste(Image.new('RGB', size, spot), (0, 0), mask.filter(ImageFilter.GaussianBlur(soft)))
        stem = (rnd.choice(['Hautstelle', 'Muttermal', 'Ausschlag', 'Bluterguss']) + '_' + rnd.choice(['Arm', 'Bein', 'Bauch', 'Hand', 'Fuss'])
                if skin else rnd.choice(['Foto', 'Schnappschuss', 'Handyfoto', 'Verband', 'Spaziergang', 'Mahlzeit']))
        img.save(w.path('Fotos', stem, w.day(3, 6 * 365), '.jpg'), quality=rnd.randint(60, 85))


# ---------------------------------------------------------------- weight, smart scale, Apple Health
def _weights(rnd: random.Random, today: dt.date, w0: float, days: int) -> list[tuple[dt.date, float]]:
    """Weighings over `days` days: a diet, a slow gain, a stable weight or a yo-yo; with holidays and skipped days."""
    goal = rnd.choice([rnd.uniform(-9, -3), rnd.uniform(-1, 1), rnd.uniform(1, 5), 0.0])
    swing, phase, every = rnd.uniform(.3, 1.8), rnd.uniform(0, 6), rnd.choice((2, 4, 7, 9))
    out, k = [], rnd.randint(0, 3)
    while k <= days:
        t = k / days
        out.append((today - dt.timedelta(days=days - k), round(w0 + goal * t ** .8 + swing * math.sin(phase + t * 9) + rnd.gauss(0, .35), 1)))
        k += max(1, int(rnd.gauss(every, 1.2))) + (rnd.randint(10, 24) if rnd.random() < .03 else 0)
    return out


def _scale_csv(w: _World, weights: list[tuple[dt.date, float]], h_m: float) -> None:
    rnd = w.rnd
    age = (w.today - w.dob).days / 365.25
    bias = rnd.gauss(0, 2)
    rows = ['Datum;Gewicht (kg);BMI;Körperfett (%);Muskelmasse (kg);Körperwasser (%);Knochenmasse (kg)']
    for d, kg in weights:
        bmi = kg / h_m ** 2
        fat = min(48, max(8, 1.2 * bmi + .23 * age - (5.4 if w.female else 16.2) + bias + rnd.gauss(0, .4)))
        lean = kg * (1 - fat / 100)
        rows.append('%s %02d:%02d;%s' % (_de(d), rnd.randint(6, 8), rnd.randint(0, 59), ';'.join(
            _num(x, 1) for x in (kg, bmi, fat, lean * .95, (100 - fat) * .72 + rnd.gauss(0, .2), lean * .05))))
    p = w.dest / 'Waage' / 'Koerperwaage_Export.csv'
    p.parent.mkdir(parents=True, exist_ok=True)
    p.write_text('\n'.join(rows) + '\n', encoding='utf-8')


def _apple_xml(rnd: random.Random, female: bool, dob: dt.date, h_m: float, weights: list[tuple[dt.date, float]], days: int, today: dt.date) -> bytes:
    R = []
    src = rnd.choice(['iPhone', 'Apple Watch', 'iPhone', 'Meine Watch'])
    add = lambda t, u, d, hh, v: R.append(  # noqa: E731
        '<Record type="HKQuantityTypeIdentifier%s" sourceName="%s" unit="%s" startDate="%s %02d:%02d:00 +0100" '
        'endDate="%s %02d:%02d:30 +0100" value="%s"/>' % (t, src, u, d, hh, rnd.randint(0, 29), d, hh, rnd.randint(30, 59), v))
    age = (today - dob).days / 365.25
    steps0, steps_up = rnd.uniform(3800, 11500), rnd.uniform(-1800, 2800)
    week = [rnd.uniform(.75, 1.3) for _ in range(7)]                   # everyone has own active weekdays
    rhr0, rhr_up, hrv0 = rnd.uniform(50, 74), rnd.uniform(-6, 3), rnd.uniform(62, 78) - .55 * age
    sys0, dia0 = rnd.gauss(112 + .25 * age, 7), rnd.gauss(76, 5)
    sleep0, bed = rnd.uniform(6.1, 7.9), rnd.uniform(-90, 60)          # bed time in minutes after midnight
    vo2 = rnd.gauss(50 - .28 * age - (5 if female else 0), 4)
    bp_every, stairs = rnd.choice((3, 5, 7, 11)), rnd.uniform(3, 16)
    off = {rnd.randint(0, days) for _ in range(rnd.randint(2, 18))}    # device not worn
    breaks = [(a, a + rnd.randint(4, 16), rnd.choice((.3, .45, 1.6, 1.9))) for a in (rnd.randint(0, days) for _ in range(rnd.randint(2, 5)))]   # ill or on holiday
    start = today - dt.timedelta(days=days)
    for k in range(days + 1):
        d = start + dt.timedelta(days=k)
        ds, t = d.isoformat(), k / days
        if k in off:
            continue
        extra = next((f for a, b, f in breaks if a <= k <= b), 1.0)
        season = 1 + .12 * math.cos((d.month - 6.5) / 12 * 2 * math.pi)
        steps = min(rnd.uniform(21000, 27000), max(350, (steps0 + steps_up * t) * week[d.weekday()] * season * extra * rnd.lognormvariate(0, .28)))
        add('StepCount', 'count', ds, 20, int(steps))
        add('DistanceWalkingRunning', 'km', ds, 20, '%.2f' % (steps * h_m * .00042 * rnd.uniform(.94, 1.06)))
        add('ActiveEnergyBurned', 'kcal', ds, 20, int(steps * .042 + max(0, rnd.gauss(90, 60))))
        add('AppleExerciseTime', 'min', ds, 20, max(0, int(steps / 300 + rnd.gauss(0, 8))))
        add('FlightsClimbed', 'count', ds, 20, max(0, int(rnd.gauss(stairs, stairs / 2))))
        rhr = rhr0 + rhr_up * t + (5 if extra < .5 else 0) + rnd.gauss(0, 1.8)
        add('RestingHeartRate', 'count/min', ds, 7, int(rhr))
        for hh in sorted(rnd.sample(range(8, 23), rnd.randint(3, 5))):
            add('HeartRate', 'count/min', ds, hh, int(rhr + rnd.uniform(6, 30) + (rnd.uniform(15, 60) if rnd.random() < .2 else 0)))
        add('HeartRateVariabilitySDNN', 'ms', ds, 6, '%.1f' % max(12, rnd.gauss(max(22, hrv0), 9)))
        if k % bp_every == 0:
            add('BloodPressureSystolic', 'mmHg', ds, 8, int(rnd.gauss(sys0, 7)))
            add('BloodPressureDiastolic', 'mmHg', ds, 8, int(rnd.gauss(dia0, 5)))
        if rnd.random() < .2:
            add('OxygenSaturation', '%', ds, 3, '%.2f' % min(1, rnd.gauss(.968, .012)))
        if rnd.random() < .05:
            add('VO2Max', 'mL/min·kg', ds, 12, '%.1f' % (vo2 + 2 * t + rnd.gauss(0, .7)))
        if rnd.random() < .93:
            late = 45 if d.weekday() >= 5 else 0
            hrs = max(3.8, min(10.2, rnd.gauss(sleep0 + late / 60, .8)))
            a = dt.datetime.combine(d, dt.time(0, 0)) + dt.timedelta(minutes=int(bed + late + rnd.gauss(0, 28)))
            b = a + dt.timedelta(hours=hrs)
            R.append('<Record type="HKCategoryTypeIdentifierSleepAnalysis" sourceName="%s" '
                     'value="HKCategoryValueSleepAnalysisAsleepCore" startDate="%s +0100" endDate="%s +0100"/>'
                     % (src, a.strftime('%Y-%m-%d %H:%M:%S'), b.strftime('%Y-%m-%d %H:%M:%S')))
    for d, kg in weights:
        add('BodyMass', 'kg', d.isoformat(), 7, '%.1f' % kg)
    add('Height', 'cm', start.isoformat(), 8, round(h_m * 100))
    bt = rnd.choices(['APositive', 'OPositive', 'BPositive', 'ABPositive', 'ANegative', 'ONegative', 'BNegative', 'ABNegative'], (37, 35, 9, 4, 6, 6, 2, 1))[0]
    me = ('<Me HKCharacteristicTypeIdentifierDateOfBirth="%s" HKCharacteristicTypeIdentifierBiologicalSex="HKBiologicalSex%s" '
          'HKCharacteristicTypeIdentifierBloodType="HKBloodType%s"/>' % (dob.isoformat(), 'Female' if female else 'Male', bt))
    return ('<?xml version="1.0" encoding="UTF-8"?>\n<HealthData locale="de_DE">\n' + me + '\n' + '\n'.join(R) + '\n</HealthData>\n').encode('utf-8')


# ---------------------------------------------------------------- the patient
def build(dest: str | Path, seed: int | None = None) -> dict[str, Any]:
    """Write the demo files into dest. Random person unless seed is given (same seed, same person).
    Returns {'name', 'sex', 'dob', 'root', 'weight_kg', 'weight_date', 'impf'} (impf = invented ImpfPass record)."""
    rnd = random.Random(seed)
    dest = Path(dest)
    dest.mkdir(parents=True, exist_ok=True)
    today = dt.date.today()
    female = rnd.random() < .5
    dob = today - dt.timedelta(days=int(rnd.triangular(30, 79, 52) * 365.25) + rnd.randint(0, 364))
    decade = max(y for y in FIRST_M if y <= max(1940, dob.year))
    last = rnd.choice(LAST)
    if rnd.random() < .07:
        last += '-' + rnd.choice([x for x in LAST if x != last])
    name = '%s %s' % (rnd.choice((FIRST_F if female else FIRST_M)[decade]), last)
    h_m = round(min(2.02, max(1.49, rnd.gauss(1.66 if female else 1.79, .065))), 2)
    bmi = min(38, max(18.8, rnd.lognormvariate(math.log(25.8), .15)))
    w0 = round(bmi * h_m * h_m, 1)
    w = _World(rnd, dest, today, name, female, dob)

    _labs(w)
    _letters(w)
    _imaging(w)
    impf = _vaccines(w)
    _invoices(w)
    _dental(w)
    _single_papers(w)
    _photos(w, rnd.randint(5, 18))

    # Apple Health export (10 to 18 months of daily data) and, for some, the export of a smart scale
    days = rnd.randint(300, 540)
    weights = _weights(rnd, today, w0, days)
    if rnd.random() < .5:
        _scale_csv(w, weights, h_m)
    xml = _apple_xml(rnd, female, dob, h_m, weights, days, today)
    (dest / 'Apple Health').mkdir(parents=True, exist_ok=True)
    with zipfile.ZipFile(dest / 'Apple Health' / 'export.zip', 'w', zipfile.ZIP_DEFLATED) as z:
        z.writestr('apple_health_export/export.xml', xml)
    return {'name': name, 'sex': 'female' if female else 'male', 'dob': dob.isoformat(), 'root': str(dest),
            'weight_kg': weights[-1][1], 'weight_date': weights[-1][0].isoformat(),
            'impf': {'checked': today.isoformat(), 'items': impf}}


if __name__ == '__main__':
    import sys
    print(build(sys.argv[1] if len(sys.argv) > 1 else 'demo-files'))
