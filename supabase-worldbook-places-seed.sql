-- Add the twenty illustrated locations to Places of the Realm.
-- Run supabase-worldbook-places.sql first, then run this file in the Supabase SQL editor.
-- The photos live in assets/places/, so deploy that folder with the site.
-- New places go after any existing ones. Places whose id or title already exists
-- are left untouched, so rerunning does not duplicate or overwrite anything.

INSERT INTO public.worldbook_places (id, title, image_url, sort_order, visible_to_players)
SELECT seed.id, seed.title, seed.image_url, base.last_order + seed.position, true
FROM (VALUES
  (1,  'place_academy_interior',         'Academy Interior',            'assets/places/academy-interior.jpg'),
  (2,  'place_alexios_library',          'Alexios Library',             'assets/places/alexios-library.jpg'),
  (3,  'place_ashforge_basement',        'Ashforge Basement',           'assets/places/ashforge-basement.jpg'),
  (4,  'place_ashforge_dining_room',     'Ashforge Dining Room',        'assets/places/ashforge-dining-room.jpg'),
  (5,  'place_ashforge_master_bed',      'Ashforge Master Bed',         'assets/places/ashforge-master-bed.jpg'),
  (6,  'place_classroom_1',              'Classroom I',                 'assets/places/classroom-1.jpg'),
  (7,  'place_dechachron_interior',      'Dechachron (Interior)',       'assets/places/dechachron-interior.jpg'),
  (8,  'place_elthizar_academy',         'Elthizar Academy',            'assets/places/elthizar-academy.jpg'),
  (9,  'place_euduneus_office',          'Euduneus'' Office',           'assets/places/euduneus-office.jpg'),
  (10, 'place_flora_fungi_interior',     'Flora & Fungi (Interior)',    'assets/places/flora-fungi-interior.jpg'),
  (11, 'place_flora_fungi_interior_2',   'Flora & Fungi (Interior 2)',  'assets/places/flora-fungi-interior-2.jpg'),
  (12, 'place_great_hall_day',           'Great Hall (Day)',            'assets/places/great-hall-day.jpg'),
  (13, 'place_great_hall_night',         'Great Hall (Night)',          'assets/places/great-hall-night.jpg'),
  (14, 'place_stables',                  'Stables',                     'assets/places/stables.jpg'),
  (15, 'place_sylviess_palace_entrance', 'Sylviess Palace Entrance',    'assets/places/sylviess-palace-entrance.jpg'),
  (16, 'place_sylviess_palace_hall',     'Sylviess Palace Hall',        'assets/places/sylviess-palace-hall.jpg'),
  (17, 'place_zenith_kirael',            'Zenith (Kirael)',             'assets/places/zenith-kirael.jpg'),
  (18, 'place_zenith_docks',             'Zenith Docks',                'assets/places/zenith-docks.jpg'),
  (19, 'place_zenith_palace_tower',      'Zenith Palace Tower',         'assets/places/zenith-palace-tower.jpg'),
  (20, 'place_zenith_trilby_cafe',       'Zenith Trilby Cafe',          'assets/places/zenith-trilby-cafe.jpg')
) AS seed(position, id, title, image_url)
CROSS JOIN (
  SELECT COALESCE(MAX(sort_order), 0) AS last_order FROM public.worldbook_places
) AS base
WHERE NOT EXISTS (
  SELECT 1
  FROM public.worldbook_places existing
  WHERE lower(btrim(existing.title)) = lower(btrim(seed.title))
)
ON CONFLICT (id) DO NOTHING;
