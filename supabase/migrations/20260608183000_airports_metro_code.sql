-- Build 3.1 / Stage 2: airports.metro_code — groups multi-airport metros under one key.
-- Consumed by 3.3's city-tier origin fan-out and (optionally) trove destination grouping.
-- Plain nullable column + explicit backfill: metro membership is NOT derivable from `city`
-- alone (e.g. Newark != New York), so this is a curated mapping, not a generated column.
-- Single-airport cities stay NULL. The >3-airport fan-out cap + ranking is deferred to 3.3.
-- Reversible: DROP COLUMN airports.metro_code;

ALTER TABLE public.airports ADD COLUMN metro_code text;

-- Cross-city metros (city name does not capture membership) — incl. Josh-approved grouping
UPDATE public.airports SET metro_code = 'NYC' WHERE iata_code IN ('JFK','LGA','EWR');
UPDATE public.airports SET metro_code = 'LAX' WHERE iata_code IN ('LAX','BUR','LGB','SNA');
UPDATE public.airports SET metro_code = 'SFO' WHERE iata_code IN ('SFO','OAK','SJC');
UPDATE public.airports SET metro_code = 'WAS' WHERE iata_code IN ('DCA','IAD','BWI');

-- Same-city multi-airport metros (IATA metropolitan-area codes as the grouping key)
UPDATE public.airports SET metro_code = 'LON' WHERE iata_code IN ('LHR','LGW','STN','LTN','LCY');
UPDATE public.airports SET metro_code = 'PAR' WHERE iata_code IN ('CDG','ORY','BVA');
UPDATE public.airports SET metro_code = 'MIL' WHERE iata_code IN ('MXP','LIN','BGY');
UPDATE public.airports SET metro_code = 'TYO' WHERE iata_code IN ('HND','NRT');
UPDATE public.airports SET metro_code = 'MOW' WHERE iata_code IN ('SVO','DME','VKO','MOW');
UPDATE public.airports SET metro_code = 'STO' WHERE iata_code IN ('ARN','BMA','NYO','STO');
UPDATE public.airports SET metro_code = 'TCI' WHERE iata_code IN ('TFN','TFS','TCI');
UPDATE public.airports SET metro_code = 'BKK' WHERE iata_code IN ('BKK','DMK');
UPDATE public.airports SET metro_code = 'BJS' WHERE iata_code IN ('PEK','PKX');
UPDATE public.airports SET metro_code = 'BRU' WHERE iata_code IN ('BRU','CRL');
UPDATE public.airports SET metro_code = 'BUE' WHERE iata_code IN ('EZE','AEP');
UPDATE public.airports SET metro_code = 'CHI' WHERE iata_code IN ('ORD','MDW');
UPDATE public.airports SET metro_code = 'DFW' WHERE iata_code IN ('DFW','DAL');
UPDATE public.airports SET metro_code = 'DXB' WHERE iata_code IN ('DXB','DWC');
UPDATE public.airports SET metro_code = 'HOU' WHERE iata_code IN ('IAH','HOU');
UPDATE public.airports SET metro_code = 'IST' WHERE iata_code IN ('IST','SAW');
UPDATE public.airports SET metro_code = 'MNL' WHERE iata_code IN ('MNL','CRK');
UPDATE public.airports SET metro_code = 'OSA' WHERE iata_code IN ('KIX','ITM');
UPDATE public.airports SET metro_code = 'REK' WHERE iata_code IN ('KEF','RKV');
UPDATE public.airports SET metro_code = 'RIO' WHERE iata_code IN ('GIG','SDU');
UPDATE public.airports SET metro_code = 'ROM' WHERE iata_code IN ('FCO','CIA');
UPDATE public.airports SET metro_code = 'SAO' WHERE iata_code IN ('GRU','CGH');
UPDATE public.airports SET metro_code = 'SEL' WHERE iata_code IN ('ICN','GMP');
UPDATE public.airports SET metro_code = 'SHA' WHERE iata_code IN ('PVG','SHA');
UPDATE public.airports SET metro_code = 'TPE' WHERE iata_code IN ('TPE','TSA');
UPDATE public.airports SET metro_code = 'VCE' WHERE iata_code IN ('VCE','TSF');
UPDATE public.airports SET metro_code = 'WAW' WHERE iata_code IN ('WAW','WMI');

CREATE INDEX IF NOT EXISTS idx_airports_metro_code
  ON public.airports (metro_code)
  WHERE metro_code IS NOT NULL;
