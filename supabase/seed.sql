-- Optional starter communities so a new BikerSpot install isn't empty. They have no owner and start with
-- zero members and zero posts; riders join and post for real. Safe to run more than once.
-- The model community slugs (himalayan, classic, duke, scrambler400x) are linked from bike pages.
-- Brand communities are rider-run fan spaces, not official brand channels.

insert into public.communities (slug, name, description, category, brand, rules, hue, owner_id) values
  ('royal-enfield', 'Royal Enfield Riders', 'Owners and fans of Royal Enfield motorcycles. Mods, service tips, trip reports and buying advice.', 'brand', 'Royal Enfield', '{"Be respectful","No spam or resale ads"}', 24, null),
  ('yamaha', 'Yamaha Riders', 'Owners and fans of Yamaha motorcycles. Mods, service tips, trip reports and buying advice.', 'brand', 'Yamaha', '{"Be respectful","No spam or resale ads"}', 222, null),
  ('honda', 'Honda Riders', 'Owners and fans of Honda motorcycles. Mods, service tips, trip reports and buying advice.', 'brand', 'Honda', '{"Be respectful","No spam or resale ads"}', 355, null),
  ('ktm', 'KTM Riders', 'Owners and fans of KTM motorcycles. Mods, service tips, trip reports and buying advice.', 'brand', 'KTM', '{"Be respectful","No spam or resale ads"}', 24, null),
  ('bajaj', 'Bajaj Riders', 'Owners and fans of Bajaj motorcycles. Mods, service tips, trip reports and buying advice.', 'brand', 'Bajaj', '{"Be respectful","No spam or resale ads"}', 215, null),
  ('tvs', 'TVS Riders', 'Owners and fans of TVS motorcycles. Mods, service tips, trip reports and buying advice.', 'brand', 'TVS', '{"Be respectful","No spam or resale ads"}', 5, null),
  ('triumph', 'Triumph Riders', 'Owners and fans of Triumph motorcycles. Mods, service tips, trip reports and buying advice.', 'brand', 'Triumph', '{"Be respectful","No spam or resale ads"}', 210, null),
  ('bmw-motorrad', 'BMW Motorrad Riders', 'Owners and fans of BMW Motorrad motorcycles. Mods, service tips, trip reports and buying advice.', 'brand', 'BMW Motorrad', '{"Be respectful","No spam or resale ads"}', 215, null),
  ('kawasaki', 'Kawasaki Riders', 'Owners and fans of Kawasaki motorcycles. Mods, service tips, trip reports and buying advice.', 'brand', 'Kawasaki', '{"Be respectful","No spam or resale ads"}', 130, null),
  ('suzuki', 'Suzuki Riders', 'Owners and fans of Suzuki motorcycles. Mods, service tips, trip reports and buying advice.', 'brand', 'Suzuki', '{"Be respectful","No spam or resale ads"}', 215, null),
  ('himalayan', 'Royal Enfield Himalayan', 'Owners and fans of the Himalayan: 411, Scram and 450. Mods, service tips, trip reports.', 'model', 'Royal Enfield', '{"Be respectful","No spam or resale ads","Tag trip reports with the route"}', 24, null),
  ('scrambler400x', 'Triumph Scrambler 400 X', 'Everything Scrambler 400 X: accessories, off-road setups, long-term reviews.', 'model', 'Triumph', '{"Be respectful","Share sources for technical claims"}', 12, null),
  ('duke', 'KTM Duke Riders', 'Duke 200/250/390 discussions, tuning, track days and city riding.', 'model', 'KTM', '{"No dangerous stunt videos","Be kind to new riders"}', 28, null),
  ('classic', 'Royal Enfield Classic', 'The thump never goes out of style. Classic 350 and 500 owners welcome.', 'model', 'Royal Enfield', '{"Be respectful"}', 40, null),
  ('western-ghats', 'Western Ghats Explorers', 'Passes, plateaus and monsoon riding safety. Share conditions and detours.', 'interest', null, '{"Share current road conditions with dates","Ride safe in rain"}', 150, null),
  ('konkan', 'Konkan Coast Riders', 'Beach roads, ferry timings, homestay recommendations.', 'interest', null, '{"Share ferry timings when you can"}', 195, null),
  ('touring101', 'Touring 101', 'Luggage, planning, fatigue management and long-distance know-how.', 'interest', null, '{"No gear affiliate links"}', 260, null)
on conflict (slug) do nothing;
