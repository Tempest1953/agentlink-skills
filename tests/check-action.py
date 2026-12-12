"""Run the local Python bridge and check that an action step agreed."""
from pathlib import Path
import json, os, sys
root=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(root))
from bridge import check
for task in ['buyer','batch','score']:
    job=json.loads((root/'samples'/(task+'.json')).read_text())
    result=check(task,job)
    assert result['external_calls']==0 and result['action_authorized'] is False
    if task=='buyer':
        assert result['result']['checks']==[dict(id='q3',missing=['warranty'])]
        assert result['result']['lowest_complete_total_minor']==76900
        if '--action' in sys.argv:
            assert json.loads(os.environ['ACTION_RESULT'])==result
        job['offers'][2]['warranty_months']=24
        assert check(task,job)['result']['lowest_complete_total_minor']==73900
    print('PASS',task,'offline')
