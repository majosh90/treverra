-- Lock down SECURITY DEFINER functions: remove implicit PUBLIC execute (anon surface);
-- demand_* keep authenticated (also guarded internally by is_admin()).
revoke execute on function public.demand_searched_destinations() from public;
revoke execute on function public.demand_wishlist() from public;
revoke execute on function public.demand_months() from public;
revoke execute on function public.demand_saved_gateways() from public;
revoke execute on function public.demand_saved_routes() from public;
grant execute on function public.demand_searched_destinations() to authenticated;
grant execute on function public.demand_wishlist() to authenticated;
grant execute on function public.demand_months() to authenticated;
grant execute on function public.demand_saved_gateways() to authenticated;
grant execute on function public.demand_saved_routes() to authenticated;
revoke execute on function public.handle_new_user() from public;
