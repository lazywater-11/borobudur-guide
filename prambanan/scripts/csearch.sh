#!/bin/bash
# usage: csearch.sh "query" [limit]  -> Commons file titles (namespace 6)
UA="BorobudurGuideBuilder/1.0 (personal offline guide)"
for i in 1 2 3; do
  r=$(curl -s -m 20 -A "$UA" --get "https://commons.wikimedia.org/w/api.php" --data-urlencode "action=query" --data-urlencode "list=search" --data-urlencode "srnamespace=6" --data-urlencode "srlimit=${2:-10}" --data-urlencode "format=json" --data-urlencode "srsearch=$1")
  echo "$r" | python3 -c "import json,sys;[print(x['title']) for x in json.load(sys.stdin)['query']['search']]" 2>/dev/null && exit 0
  sleep 4
done
echo "FAILED: $1"
