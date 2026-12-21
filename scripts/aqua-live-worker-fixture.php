<?php
define('ABSPATH',$argv[1].'/');
function get_option($key,$default=null) {return $key==='aqua_live_build_enabled'?$GLOBALS['argv'][5]:$default;}
function add_action(...$args) {}
function wp_json_encode($data) {return json_encode($data);}
function aqua_build_queue_read() {return json_decode(file_get_contents($GLOBALS['argv'][3]),true);}
function aqua_build_queue_key($e) {return $e['type'].':'.$e['id'];}
function aqua_build_queue_token($e) {return 'event:'.$e['event_id'];}
function aqua_build_queue_snapshot(array $events) {
    $snapshot=[];
    foreach ($events as $e) $snapshot[aqua_build_queue_key($e)]=aqua_build_queue_token($e);
    return $snapshot;
}
function aqua_build_queue_ack(array $snapshot) {
    $old=aqua_build_queue_read();
    $remaining=array_filter($old,static fn($e)=>($snapshot[aqua_build_queue_key($e)]??null)!==aqua_build_queue_token($e));
    file_put_contents($GLOBALS['argv'][3],json_encode(array_values($remaining)));
    return count($old)-count($remaining);
}
function aqua_build_table_shortcode($id) {return null;}
function vcs_get_tablepress_pure_data($id) {return json_decode(file_get_contents($GLOBALS['argv'][4]),true)[$id]??null;}
function fixture_aqua_raw() {return json_decode(file_get_contents($GLOBALS['argv'][6]),true);}
class WP_Query { public array $posts=[]; function __construct($args) {
    $raw=fixture_aqua_raw();
    if ($raw && (string)($raw['acf']['origin_product_id']??'')===$args['meta_query'][0]['value']) $this->posts=[(int)$raw['id']];
}}
class WP_REST_Request { public function __construct($method,$route) {} public function set_query_params($params) {} }
function get_post_type($id) {return $id===(int)(fixture_aqua_raw()['id']??0)?'product':null;}
function get_post_status($id) {return get_post_type($id)==='product'?'publish':null;}
function get_post_meta($id,$key,$single) {return fixture_aqua_raw()['acf']['origin_product_id']??'';}
function rest_do_request($request) {return new class {
    function is_error() {return false;}
    function get_data() {return [fixture_aqua_raw()];}
};}
function wc_get_product($id) {return new class { function get_stock_status($mode) {return 'outofstock';} };}
function is_wp_error($value) {return $value===null;}
function wp_safe_remote_post($url,$args) {
    if ($url!=='https://aquathanhxuan.com/api/live-build/render') throw new RuntimeException('Unequal fixture target');
    $headers=[];
    foreach ($args['headers'] as $key=>$value) $headers[]=$key.': '.$value;
    $context=stream_context_create(['http'=>['method'=>'POST','header'=>implode("\r\n",$headers),'timeout'=>25,'ignore_errors'=>true]]);
    $body=file_get_contents('http://127.0.0.1:4329/api/live-build/render',false,$context);
    if ($body===false || !preg_match('/[ ]([0-9]{3})[ ]/',$http_response_header[0]??'', $found)) return null;
    return ['status'=>(int)$found[1],'body'=>$body];
}
function wp_remote_retrieve_response_code($result) {return $result['status'];}
function wp_remote_retrieve_body($result) {return $result['body'];}
require $argv[2];
echo aqua_live_run_once();
